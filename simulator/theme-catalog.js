/* Shared visual preset loader. No equipment data or command bindings. */
(() => {
  const base = new URL(".", document.currentScript.src);
  const presets = Object.freeze([
    {id:"original", label:"Original Beta 1"},
    {id:"made-in-ms-paint", label:"Ghostbusters ’95"},
    {id:"slimed-style", label:"Slimed Style"},
    {id:"digital-field-84", label:"Digital Field ’84"},
    {id:"transit-dispatch", label:"Transit Dispatch"},
    {id:"cryogenic-response", label:"Cryogenic Response"},
    {id:"containment-forge", label:"Containment Forge"},
    {id:"creator-template", label:"Creator Template"},
  ].map(Object.freeze));
  const ids = new Set(presets.slice(1).map(p => p.id));
  const registered = new Map();
  const loading = new Map();
  const isImage = url => typeof url === "string" &&
    /^data:image\/webp;base64,[a-z0-9+/]+={0,2}$/i.test(url);
  const screenNames = ["pack","field-lock","audio","music","more","stream","sensors","power"];
  const valid = (bundle) => bundle?.version === 1 && isImage(bundle.audioOptions) &&
    Object.keys(bundle.themeArt || {}).length === screenNames.length &&
    screenNames.every(key => isImage(bundle.themeArt[key])) &&
    Object.values(bundle.images || {}).length > 0 &&
    Object.values(bundle.images).every(isImage);

  function register(id, bundle) {
    if (ids.has(id) && valid(bundle)) {
      registered.set(id,Object.freeze({
        version:1,
        images:Object.freeze({...bundle.images}),
        themeArt:Object.freeze({...bundle.themeArt}),
        audioOptions:bundle.audioOptions,
      }));
    }
  }

  function load(id) {
    if (!ids.has(id)) return Promise.reject(new Error("Unknown artwork preset"));
    if (registered.has(id)) return Promise.resolve(registered.get(id));
    if (!loading.has(id)) {
      const task = new Promise((resolve, reject) => {
        const script=document.createElement("script");
        const cleanup=()=>{clearTimeout(timer);script.remove()};
        const timer=setTimeout(()=>{cleanup();reject(new Error("Artwork preset timed out"))},12000);
        script.src=new URL("theme-"+id+".js",base);
        script.onload=()=>{
          cleanup();
          if (registered.has(id)) resolve(registered.get(id));
          else reject(new Error("Artwork preset is invalid"));
        };
        script.onerror=()=>{cleanup();reject(new Error("Artwork preset is unavailable"))};
        document.head.append(script);
      }).finally(()=>loading.delete(id));
      loading.set(id,task);
    }
    return loading.get(id);
  }

  globalThis.ProtonLinkThemes = Object.freeze({presets,load,register});
})();
