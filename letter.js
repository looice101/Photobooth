// The letter: write it, seal it, open it
// Wrapped in a function, not bare { }: older iPhones lose variables that are only inside { }
(function () {
const $ = id => document.getElementById(id);
const box = $('letter'), stage = $('stage');

// Put the flower drawings into every <img data-flower="...">
box.querySelectorAll('[data-flower]').forEach(img => {
  img.src = URL.createObjectURL(new Blob([FLOWERS[img.dataset.flower]], { type: 'image/svg+xml' }));
});

// Remember the letter in this browser only
try { $('words-in').value = localStorage.getItem('letter') || ''; } catch {}
if (!$('words-in').value) $('words-in').value = `Hey you,

I made us something small.
Look at your face in the third one.
I laugh every single time.

Love, me`;
$('words-in').addEventListener('input', () => { try { localStorage.setItem('letter', $('words-in').value); } catch {} });

function show(step) {
  $('write').hidden = step != 'write';
  $('opening').hidden = step != 'opening';
  box.scrollTop = 0;
}

// index.html calls this with the finished strip
window.openLetter = strip => {
  strip.toBlob(b => {
    const url = URL.createObjectURL(b);
    box.querySelectorAll('[data-strip]').forEach(img => img.src = url);
  }, 'image/jpeg', .92);
  box.classList.toggle('pair', strip.width > 600);   // two strips side by side need more room
  show('write');
  box.showModal();
};

$('sealit').addEventListener('click', () => {
  // textContent, not innerHTML: whatever someone types stays plain text and can never run as code
  $('words').textContent = $('words-in').value;
  stage.classList.remove('open');
  show('opening');
  $('seal').focus({ preventScroll: true });
});
$('seal').addEventListener('click', () => stage.classList.add('open'));   // the whole animation starts here
$('replay').addEventListener('click', () => { stage.classList.remove('open'); box.scrollTop = 0; });
$('edit').addEventListener('click', () => show('write'));
$('slow').addEventListener('change', e => box.style.setProperty('--s', e.target.checked ? 3 : 1));
box.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => box.close()));
})();
