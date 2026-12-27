// Sending a letter: save it in Supabase, get an id back, make a link out of it
// Wrapped in a function, not bare { }: older iPhones lose variables that are only inside { }
(function () {
const $ = id => document.getElementById(id);
const box = $('letter'), stage = $('stage');
const url = SETTINGS.url.trim().replace(/\/+$/, '').replace(/\/rest\/v1$/, ''), key = SETTINGS.key.trim();
const secret = /^sb_secret_/.test(key);
const live = /^https?:$/.test(location.protocol) && !window.claude?.use;   // false when double-clicked or viewed inside Claude
const say = t => { $('sendmsg').textContent = t; };

// Ask Supabase to run one of the two functions from supabase-setup.sql
async function ask(name, body) {
  const r = await fetch(`${url}/rest/v1/rpc/${name}`, {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!r.ok) { const e = await r.json().catch(() => ({})); throw new Error(e.message || 'error ' + r.status); }
  return r.json();
}

// Save a picture the way each device likes it.
// Computers: a normal download. Phones: the share menu, which has "Save Image".
// If neither works (like inside Instagram), show the picture big so it can be pressed and held.
window.savePicture = async file => {
  if (!matchMedia('(pointer: coarse)').matches) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file); a.download = file.name; document.body.append(a); a.click(); a.remove();
    return 'Saved to your downloads.';
  }
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return ''; }
    catch (e) { if (e.name == 'AbortError') return ''; }        // they closed the menu, that's fine
  }
  $('holdpic').src = URL.createObjectURL(file); $('hold').showModal();
  return '';
};
$('holdclose').addEventListener('click', () => $('hold').close());

let strip = null, link = '', gift = null;
const openLetter = window.openLetter;
window.openLetter = canvas => { strip = canvas; openLetter(canvas); };

// A smaller copy of the strip, so the letter opens fast on a phone
function small(c) {
  const h = 1500, out = Object.assign(document.createElement('canvas'), { width: Math.round(c.width * h / c.height), height: h });
  const g = out.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, out.width, h);
  return out.toDataURL('image/jpeg', .84);
}
function fresh() { link = ''; $('linkrow').hidden = true; $('send').hidden = false; $('send').disabled = false; say(''); }
$('sealit').addEventListener('click', fresh);

$('send').addEventListener('click', async () => {
  if (secret) return say('Stop: settings.js has your secret key. Replace it with the publishable one, and make a new secret key in Supabase.');
  if (!live) return say('Sending works from your live website, not from this copy.');
  if (!url || !key) return say('Sending isn’t set up yet. Add your Supabase details to settings.js.');
  const words = $('words').textContent.trim();
  if (!words) return say('Your letter is empty. Write a few words first.');
  $('send').disabled = true; say('Sending...');
  try {
    const id = await ask('send_letter', { p_words: words, p_strip: small(strip) });
    link = `${location.origin}${location.pathname}#letter-${id}`;
    $('link').value = link; $('linkrow').hidden = false; $('send').hidden = true; $('share').hidden = !navigator.share;
    say('Your letter is ready. Anyone with this link can read it. It stops working after 30 days.');
  } catch (e) {
    console.error('Sending failed:', e); $('send').disabled = false;
    say(e.message == 'too many letters' ? 'Lots of letters just went out. Try again in an hour.' : 'That didn’t send. Check your internet and try again.');
  }
});
$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(link); say('Copied! Paste it in a text.'); }
  catch { $('link').select(); say('Press and hold the link to copy it.'); }
});
$('share').addEventListener('click', () => navigator.share({ title: 'Something came for you', url: link }).catch(() => {}));

// Someone opened a link that ends in #letter-<id>
async function receive() {
  const id = location.hash.match(/^#letter-([0-9a-f-]{36})$/i)?.[1];
  if (!id) return;
  const tip = box.querySelector('.tip'), ready = tip.textContent;
  box.classList.add('gift'); stage.classList.remove('open');
  $('write').hidden = true; $('opening').hidden = false; $('seal').disabled = true;
  tip.textContent = 'Getting your letter...';
  if (!box.open) box.showModal();
  try {
    const letter = await ask('open_letter', { p_id: id });
    if (!letter) { tip.textContent = 'This letter isn’t here anymore. Letters last 30 days.'; return; }
    if (!letter.strip.startsWith('data:image/jpeg;base64,')) throw new Error('not a picture');
    $('words').textContent = letter.words;             // plain text only, so a letter can never run code
    const imgs = [...box.querySelectorAll('[data-strip]')];
    imgs.forEach(i => { i.src = letter.strip; });
    await imgs[0].decode();
    box.classList.toggle('pair', imgs[0].naturalWidth / imgs[0].naturalHeight > .4);
    const bytes = Uint8Array.from(atob(letter.strip.split(',')[1]), c => c.charCodeAt(0));
    gift = new File([bytes], 'photo-strip.jpg', { type: 'image/jpeg' });
    $('seal').disabled = false; tip.textContent = ready; $('seal').focus({ preventScroll: true });
  } catch (e) {
    console.error('Opening failed:', e);
    tip.textContent = 'The letter didn’t load. Check your internet and refresh the page.';
  }
}
$('keep').addEventListener('click', () => { if (gift) savePicture(gift); });
$('own').addEventListener('click', () => {
  history.replaceState(null, '', location.pathname);
  box.classList.remove('gift'); stage.classList.remove('open'); $('seal').disabled = false; box.close();
});
addEventListener('hashchange', receive);
receive();
})();
