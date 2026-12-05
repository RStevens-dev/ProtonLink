"""Read/write the strictly bounded, local-only ProtonLink review share format."""
import io
import json
import struct
from zipfile import ZIP_STORED, ZipFile, ZipInfo
from zlib import crc32

from PIL import Image

ENTRIES = (("manifest.json", 4096), ("workshop.json", 16_000_000),
           ("proofs/pack-controls.png", 2_000_000))
MAX_SHARE_FILE = 18_100_000
MANIFEST = {"format": "protonlink-review-share", "version": 1, "workshop": "workshop.json",
            "proof": "proofs/pack-controls.png", "proofKind": "editor-pack-rehearsal"}


def read_share(raw):
    invalid = ValueError("Invalid or unsupported ProtonLink review ZIP")
    data = memoryview(raw)
    end = len(data) - 22
    if not 0 <= end <= MAX_SHARE_FILE - 22:
        raise invalid
    sig, disk, directory, count, total, length, start, comment = struct.unpack_from("<4s4H2IH", data, end)
    if (sig, disk, directory, count, total, comment) != (b"PK\x05\x06", 0, 0, 3, 3, 0) or start + length != end:
        raise invalid
    c, l, opened = start, 0, []
    for name, limit in ENTRIES:
        target = name.encode("ascii")
        n = len(target)
        if c + 46 + n > end or l + 30 + n > start:
            raise invalid
        sig, _, need, flags, method, _, _, checksum, packed, size, names, extra, note, disk, _, attrs, offset = \
            struct.unpack_from("<4s6H3I5H2I", data, c)
        local, local_need, local_flags, local_method, _, _, local_crc, local_packed, local_size, local_names, local_extra = \
            struct.unpack_from("<4s5H3I2H", data, l)
        begin = l + 30 + n
        if ((sig,need,flags,method,names,extra,note,disk,offset) != (b"PK\x01\x02",20,0,0,n,0,0,0,l)
                or (local,local_need,local_flags,local_method,local_names,local_extra)
                != (b"PK\x03\x04",20,0,0,n,0)
                or attrs >> 28 == 10 or not 0 < size <= limit or size != packed or size != local_size
                or size != local_packed or checksum != local_crc or begin + size > start
                or data[c+46:c+46+n] != target or data[l+30:l+30+n] != target):
            raise invalid
        member = data[begin:begin+size]
        if crc32(member) != checksum:
            raise invalid
        opened.append(bytes(member))
        c, l = c + 46 + n, begin + size
    if c != end or l != start:
        raise invalid
    manifest, workshop, proof = opened
    try:
        meta, doc = json.loads(manifest), json.loads(workshop)
        if (meta != MANIFEST or type(meta.get("version")) is not int or not isinstance(doc,dict)
                or doc.get("format") != "protonlink-workshop" or type(doc.get("version")) is not int or doc["version"] != 1):
            raise invalid
        with Image.open(io.BytesIO(proof)) as image:
            if image.format != "PNG" or image.size != (665, 610):
                raise invalid
            image.verify()
        with Image.open(io.BytesIO(proof)) as image:
            image.load()
    except (OSError, ValueError, AttributeError, SyntaxError, Image.DecompressionBombError):
        raise invalid from None
    return workshop


def write_share(destination, workshop, proof):
    mb = json.dumps(MANIFEST, indent=2).encode("utf-8") + b"\n"
    buffer = io.BytesIO()
    with ZipFile(buffer, "w", compression=ZIP_STORED) as archive:
        for (name, limit), raw in zip(ENTRIES,(mb,workshop,proof)):
            if not 0 < len(raw) <= limit:
                raise ValueError(f"Review share item exceeds its limit: {name}")
            info = ZipInfo(name)
            info.create_system = 0
            archive.writestr(info,raw)
    raw = buffer.getvalue()
    read_share(raw)
    with destination.open("xb") as handle:
        handle.write(raw)

