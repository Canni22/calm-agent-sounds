// Builds the listening page from the pack manifests (packs/<pack>/openpeon.json).
const PACKS = ['calm-studio', 'calm-glass'];
const MEANING = {
  'session.start': 'A session starts',
  'task.acknowledge': 'Your prompt was received',
  'task.complete': 'The agent is done',
  'task.error': 'Something failed',
  'input.required': 'The agent needs you: a permission or a question',
  'resource.limit': 'A limit was hit: context, rate or credits',
  'session.end': 'The session ends',
  'task.progress': 'A long task is still running',
};

let current = null;
function play(url) {
  current?.pause();
  current = new Audio(url);
  current.volume = 0.8;
  current.play().catch(() => {});
}

const host = document.querySelector('#packs');
host.textContent = '';

for (const name of PACKS) {
  let manifest;
  try {
    manifest = await (await fetch(`./packs/${name}/openpeon.json`)).json();
  } catch {
    host.insertAdjacentHTML('beforeend', `<p>Could not load ${name}.</p>`);
    continue;
  }
  const section = document.createElement('section');
  section.setAttribute('aria-labelledby', `pack-${name}`);
  section.innerHTML = `<h3 id="pack-${name}">${manifest.display_name}</h3><p>${manifest.description}</p><p class="hint">Use it with <code>CALM_PACK=${name}</code></p>`;
  const list = document.createElement('ul');
  list.className = 'cues';
  for (const [category, { sounds }] of Object.entries(manifest.categories)) {
    const li = document.createElement('li');
    li.className = 'cue';
    li.innerHTML = `<p class="cue-name"><code>${category}</code></p><p class="cue-when">${MEANING[category] ?? ''}</p><div class="cue-actions"></div>`;
    const actions = li.querySelector('.cue-actions');
    sounds.forEach((s, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ghost small';
      btn.textContent = `Play ${i + 1}`;
      btn.setAttribute('aria-label', `Play ${manifest.display_name}, ${category}, variant ${i + 1}: ${s.label}`);
      btn.title = s.label;
      btn.addEventListener('click', () => play(`./packs/${name}/${s.file}`));
      actions.append(btn);
    });
    list.append(li);
  }
  section.append(list);
  host.append(section);
}
