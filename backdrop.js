// Green screen without the green sheet.
// 1. cut()   asks a small AI model "is this pixel a person?" and keeps the answers as a mask
// 2. paste() uses that mask like a cookie cutter, then slides a scene in behind
// Everything runs in this browser. No photo is uploaded.
// Wrapped in a function, not bare { }: older iPhones lose variables that are only inside { }
(function () {
let engine = null, loading = null, clock = 0;

// Add one of our own files to the page and wait for it
const addScript = src => new Promise((ok, no) => {
  const s = document.createElement('script');
  s.src = src; s.onload = ok; s.onerror = () => no(new Error('missing file: ' + src));
  document.head.append(s);
});
function bytes(text) {                               // a plain loop is much faster than Uint8Array.from here
  const raw = atob(text), out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

// Newer phones have a math shortcut called SIMD. This tiny program only counts as valid if the phone has it.
// iPhones before iOS 16.4 don't, so they get the slower engine that works without it.
function fast() {
  try {
    return WebAssembly.validate(new Uint8Array([0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11]));
  } catch (e) { return false; }
}

async function load() {
  if (!loading) loading = (async () => {
    // Plain scripts, not import() or fetch(): browsers block those when a page is opened by double-clicking
    const [glue, zipped] = fast() ? ['vision_wasm_internal.js', 'engine.js'] : ['vision_wasm_nosimd_internal.js', 'engine-nosimd.js'];
    await Promise.all(['unzip.js', 'vision.js', 'person-model.js', glue, zipped].map(f => addScript('vision/' + f)));
    const wasm = new Blob([fflate.gunzipSync(bytes(VISION_ENGINE))], { type: 'application/wasm' });
    window.VISION_ENGINE = null;                       // free the memory
    engine = await Vision.ImageSegmenter.createFromOptions(
      { wasmBinaryPath: URL.createObjectURL(wasm) },
      { baseOptions: { modelAssetBuffer: bytes(PERSON_MODEL), delegate: 'CPU' },
        runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
  })();
  try { await loading; } catch (e) { loading = null; throw e; }
}

const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// Returns a see-through canvas: solid where there is a person, clear everywhere else
function cut(photo) {
  const w = 528, h = Math.round(528 * photo.height / photo.width);
  const small = canvas(w, h);
  small.getContext('2d').drawImage(photo, 0, 0, w, h);
  let mask;
  clock = Math.max(clock + 1, performance.now());
  engine.segmentForVideo(small, clock, result => {
    const m = result.confidenceMasks[0], sure = m.getAsFloat32Array();   // 0 = background, 1 = person
    mask = canvas(m.width, m.height);
    const g = mask.getContext('2d'), out = g.createImageData(m.width, m.height);
    for (let i = 0; i < sure.length; i++) {
      // under .5 is background, over .85 is person, and in between is a soft edge
      const t = Math.min(1, Math.max(0, (sure[i] - .5) / .35));
      out.data[i * 4 + 3] = 255 * t * t * (3 - 2 * t);
    }
    g.putImageData(out, 0, 0);
  });
  return mask;
}

function paste(photo, mask, scene) {
  const out = canvas(photo.width, photo.height), g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(mask, 0, 0, out.width, out.height);
  g.globalCompositeOperation = 'source-in';          // keep the photo only where the mask is solid
  g.drawImage(photo, 0, 0);
  g.globalCompositeOperation = 'destination-over';   // now draw behind what is already there
  cover(g, scene, 0, 0, out.width, out.height);
  return out;
}

// Fill a box with a picture, cropping the extra, never stretching
function cover(g, img, x, y, w, h) {
  const iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height, k = Math.max(w / iw, h / ih);
  g.drawImage(img, (iw - w / k) / 2, (ih - h / k) / 2, w / k, h / k, x, y, w, h);
}

window.Backdrop = { load, addScript, cut, paste, cover, get ready() { return !!engine; } };
})();
