#!/usr/bin/env python3
"""Compile and build a Workshop without installing it or altering the stock tree."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

from compile_local_workshop import ROOT, compile_workshop

# Keep imports usable when invoked as a script from any working directory.
if str(ROOT) not in sys.path:
    sys.path.insert(0,str(ROOT))
from scripts.verify_release import factory_partition, PARTITION_RECORD, CHECKSUM_MARKER

COMPILER=ROOT/"tools/visual-editor"
STOCK_APP=4*1024*1024
MAX_APP=6*1024*1024


def run(argv, cwd=ROOT):
    subprocess.run([str(a) for a in argv],cwd=cwd,check=True)


def preserved_table(actual,stock,factory_size):
    """Check all ESP-IDF records; only the factory app size may differ."""
    def records(raw):
        result=[]
        for i in range(0,len(raw),PARTITION_RECORD.size):
            entry=raw[i:i+PARTITION_RECORD.size]
            if entry.startswith(CHECKSUM_MARKER):
                return result
            result.append(PARTITION_RECORD.unpack(entry))
        raise ValueError("Invalid partition record terminator.")
    start,end,preserves=factory_partition(actual)
    stock_start,stock_end,stock_preserves=factory_partition(stock)
    relaxed=lambda row:row[:4]+((0 if row[1:3]==(0,0) else row[4]),)+row[5:]
    if (not preserves or not stock_preserves or stock_end-stock_start!=STOCK_APP or
            start!=stock_start or end-start!=factory_size or
            list(map(relaxed,records(actual)))!=list(map(relaxed,records(stock)))):
        raise ValueError("The output changed a partition other than the allowed factory app size.")
    return start


def build(source,out,chromium=None,partition="auto"):
    idf=shutil.which("idf.py")
    idf_path=os.environ.get("IDF_PATH")
    if not idf or not idf_path:
        raise ValueError("Activate the ESP-IDF v5.4 environment first.")
    report=compile_workshop(source,out,chromium)
    # A private source tree is also an isolation boundary: no old native
    # profile, sdkconfig credentials, partition file, or build cache leaks in.
    source_firmware=ROOT/"firmware"
    work=out/"firmware-source"
    work.mkdir()
    for name in ("CMakeLists.txt","sdkconfig.defaults","partitions.csv"):
        shutil.copy2(source_firmware/name,work/name)
    shutil.copytree(source_firmware/"main",work/"main",
                    ignore=shutil.ignore_patterns("generated","__pycache__"))
    managed=Path(os.environ.get("PROTONLINK_LOCAL_MANAGED_COMPONENTS",source_firmware/"managed_components"))
    if managed.is_dir():
        shutil.copytree(managed,work/"managed_components")
    table=(work/"partitions.csv").read_text()
    stock="factory,  app,  factory, ,        4M,"
    if table.count(stock)!=1:
        raise ValueError("Unexpected stock partition layout; cannot safely enlarge only the factory app.")
    # Auto compiles against 6 MiB, then retains the exact stock table
    # if the actual linked application fits. Nothing is written to a watch.
    table_file=work/"partitions.csv"
    if partition!="stock":
        table_file.write_text(table.replace(stock,"factory,  app,  factory, ,        6M,"))
    gen=[sys.executable,COMPILER/"export_pack.py","--out",work/"main/generated",
         "--project",out/"stock-theme-design.json"]
    if (out/"stock-button-profile.json").is_file():
        gen.extend(("--button-profile",out/"stock-button-profile.json"))
    if chromium:
        gen.extend(("--chromium",chromium))
    run(gen)
    args=[idf,"-B",out/"build","-D","PROTONLINK_WORKSHOP_HEADER="+str(out/"workshop_layout.h")]
    if not shutil.which("ninja"):
        args.extend(("-G","Unix Makefiles"))
    run([*args,"set-target","esp32s3"],work)
    app=out/"build/protonlink_watch.bin"
    try:
        run([*args,"build"],work)
    except subprocess.CalledProcessError:
        if partition=="stock" and app.is_file() and app.stat().st_size>STOCK_APP:
            raise ValueError(f"App is {app.stat().st_size:,} bytes and will not fit the stock 4 MiB partition; choose auto or expanded.") from None
        raise
    chosen=STOCK_APP if partition=="stock" else MAX_APP
    if partition=="auto" and app.stat().st_size<=STOCK_APP:
        print("Application fits the stock 4 MiB factory partition; using the stock table.",flush=True)
        table_file.write_text(table)
        run([*args,"build"],work)
        chosen=STOCK_APP
    elif partition!="stock":
        print("Using a local 6 MiB factory app partition; all offsets and the NVS region remain stock.",flush=True)
    cfg=set((work/"sdkconfig").read_text().splitlines())
    blank={'CONFIG_PROTONLINK_'+setting+'=""' for setting in ("WIFI_SSID","WIFI_PASSWORD","STATUS_URL")}
    if not blank<=cfg:
        raise ValueError("Build unexpectedly contains nonempty default connection setup.")
    if not 0<app.stat().st_size<=chosen:
        raise ValueError("App exceeds the chosen factory partition.")
    stock_binary=out/"stock-partition-table.bin"
    run([sys.executable,Path(idf_path)/"components/partition_table/gen_esp32part.py",
         source_firmware/"partitions.csv",stock_binary])
    factory_offset=preserved_table((out/"build/partition_table/partition-table.bin").read_bytes(),
                                   stock_binary.read_bytes(),chosen)
    shutil.copy2(work/"main/fonts/OFL.txt",out/"build/IBM-Plex-OFL.txt")
    run([sys.executable,ROOT/"scripts/collect_watch_notices.py","--idf",idf_path,
         "--managed",work/"managed_components","--out",out/"build/THIRD-PARTY-NOTICES.txt"])
    revision=subprocess.check_output(["git","rev-parse","HEAD"],cwd=ROOT,text=True).strip()
    run([sys.executable,"-m","scripts.package_watch_preview",out/"build",out/"watch",
         "--revision",revision+" / local Workshop "+report["inputSha256"][:12]])
    report["applicationBytes"]=app.stat().st_size
    report["factoryPartition"]={"choice":"stock" if chosen==STOCK_APP else "expanded-local",
                                "offset":factory_offset,"size":chosen,"preservesStockNvs":True}
    with app.open("rb") as binary:
        report["applicationSha256"]=hashlib.file_digest(binary,"sha256").hexdigest()
    (out/"layout-manifest.json").write_text(json.dumps(report,indent=2)+"\n")
    return report


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source",type=Path,help="Saved project, Workshop JSON, or ProtonLink review ZIP")
    parser.add_argument("--out",type=Path,required=True,help="New or empty output folder")
    parser.add_argument("--chromium",help="Optional path to installed Chromium")
    parser.add_argument("--partition",choices=("auto","stock","expanded"),default="auto",
                        help="Auto keeps stock 4 MiB if it fits; expanded uses 6 MiB without moving other partitions.")
    args=parser.parse_args()
    try:
        report=build(args.source.resolve(),args.out.resolve(),args.chromium,args.partition)
    except (ValueError,OSError,AssertionError,subprocess.CalledProcessError) as e:
        parser.exit(1,f"Local Workshop build stopped: {e}\n")
    print(f"Built {len(report['pages'])} authored pages, {report['applicationBytes']:,} bytes.")
    print(f"Firmware and SHA256SUMS are in {args.out.resolve()/'watch'}. No device was opened or flashed.")


if __name__=="__main__":
    main()
