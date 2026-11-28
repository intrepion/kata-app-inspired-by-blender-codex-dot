import { Viewport, History, download, exportOBJ, clamp } from './core.js';
import { starter, object, meshes, validate, palette, bounds } from './model.js';
const $ = (id) => document.getElementById(id), key = 'kata-formyard-v1', history = new History();
let doc = starter(), selected = doc.objects[1].id, wire = false, dirty = false;
const testing = new URLSearchParams(location.search).has('test');
try {
    const saved = testing ? null : localStorage.getItem(key);
    if (saved) {
        doc = validate(JSON.parse(saved));
        dirty = true;
        selected = doc.objects[0]?.id;
    }
}
catch {
    $('status').textContent = 'Autosave unavailable. Download projects for backups.';
}
const viewport = new Viewport($('viewport'));
viewport.onResize = render;
function status(text) { $('status').textContent = text; }
function render() { viewport.render(meshes(doc), selected ?? null, wire); }
function saveLocal() { dirty = true; try {
    !testing && localStorage.setItem(key, JSON.stringify(doc));
    status('Saved in this browser · Download for a backup');
}
catch {
    status('Browser storage unavailable. Use Save project.');
} }
function commit(fn) { history.push(doc); fn(); saveLocal(); ui(); }
function ui() {
    $('project-title').textContent = doc.name;
    $('object-count').textContent = String(doc.objects.length).padStart(2, '0');
    $('objects').replaceChildren();
    for (const o of doc.objects) {
        let b = document.createElement('button');
        b.className = 'object' + (o.id === selected ? ' active' : '');
        b.setAttribute('aria-pressed', String(o.id === selected));
        const dot = document.createElement('span');
        dot.className = 'swatch';
        dot.style.background = o.color;
        const label = document.createElement('span');
        label.className = 'label';
        label.textContent = o.name;
        const kind = document.createElement('span');
        kind.className = 'kind';
        kind.textContent = o.hidden ? 'hidden' : o.type;
        b.append(dot, label, kind);
        b.onclick = () => { selected = o.id; ui(); };
        $('objects').append(b);
    }
    const o = doc.objects.find(o => o.id === selected);
    $('inspector').hidden = !o;
    $('empty-selection').hidden = !!o;
    for (let id of ['delete', 'duplicate'])
        $(id).disabled = !o;
    $('undo').disabled = !history.past.length;
    $('redo').disabled = !history.future.length;
    if (o) {
        $('name').value = o.name;
        $('color').value = o.color;
        $('visible').checked = !o.hidden;
        document.querySelectorAll('[data-prop]').forEach(e => e.value = String(o[e.dataset.prop][+e.dataset.axis]));
        document.querySelectorAll('[data-color]').forEach(e => e.classList.toggle('active', e.dataset.color === o.color));
    }
    render();
}
for (const [prop, label, step, min, max] of [['position', 'Position', .1, -20, 20], ['rotation', 'Rotation · degrees', 5, -360, 360], ['scale', 'Scale', .1, .1, 20]]) {
    let row = document.createElement('div');
    row.className = 'transform-row';
    let l = document.createElement('label');
    l.textContent = label;
    row.append(l);
    let xyz = document.createElement('div');
    xyz.className = 'xyz';
    ['X', 'Y', 'Z'].forEach((axis, i) => { let wrap = document.createElement('label'); wrap.textContent = axis; let input = document.createElement('input'); Object.assign(input, { type: 'number', step, min, max }); input.dataset.prop = prop; input.dataset.axis = String(i); input.setAttribute('aria-label', `${label.split(' ·')[0]} ${axis}`); input.onchange = () => { if (input.value.trim() === '' || !Number.isFinite(+input.value)) {
        ui();
        return;
    } let value = clamp(+input.value, min, max); commit(() => doc.objects.find(o => o.id === selected)[prop][i] = value); }; wrap.append(input); xyz.append(wrap); });
    row.append(xyz);
    $('transforms').append(row);
}
for (const color of palette) {
    let b = document.createElement('button');
    b.dataset.color = color;
    b.style.background = color;
    b.setAttribute('aria-label', `Surface ${color}`);
    b.onclick = () => commit(() => doc.objects.find(o => o.id === selected).color = color);
    $('palette').append(b);
}
for (let b of document.querySelectorAll('[data-add]'))
    b.onclick = () => { if (doc.objects.length >= 40)
        return status('This small studio holds up to 40 objects.'); commit(() => { const o = object(b.dataset.add, b.dataset.add[0].toUpperCase() + b.dataset.add.slice(1), { position: [0, 0, 0] }); doc.objects.push(o); selected = o.id; }); status('Shape added. Adjust its position and scale in the inspector.'); };
$('name').onchange = () => commit(() => doc.objects.find(o => o.id === selected).name = $('name').value.trim() || 'Untitled shape');
$('color').onchange = () => commit(() => doc.objects.find(o => o.id === selected).color = $('color').value);
$('visible').onchange = () => commit(() => doc.objects.find(o => o.id === selected).hidden = !$('visible').checked);
$('reset-transform').onclick = () => commit(() => Object.assign(doc.objects.find(o => o.id === selected), { position: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] }));
$('duplicate').onclick = () => { if (doc.objects.length >= 40)
    return status('Maximum 40 shapes.'); commit(() => { const old = doc.objects.find(o => o.id === selected), o = object(old.type, old.name + ' copy', { color: old.color, position: old.position.map((v, i) => clamp(v + (i === 0 ? .5 : 0), -20, 20)), rotation: [...old.rotation], scale: [...old.scale] }); o.name = o.name.slice(0, 80); doc.objects.push(o); selected = o.id; }); };
$('delete').onclick = () => commit(() => { doc.objects = doc.objects.filter(o => o.id !== selected); selected = doc.objects[0]?.id; });
$('undo').onclick = () => { const d = history.undo(doc); if (d) {
    doc = d;
    selected = doc.objects.some(o => o.id === selected) ? selected : doc.objects[0]?.id;
    saveLocal();
    ui();
    status('Undone.');
} };
$('redo').onclick = () => { const d = history.redo(doc); if (d) {
    doc = d;
    selected = doc.objects.some(o => o.id === selected) ? selected : doc.objects[0]?.id;
    saveLocal();
    ui();
    status('Redone.');
} };
function setWire(v) { wire = v; $('wire').classList.toggle('active', v); $('solid').classList.toggle('active', !v); $('wire').setAttribute('aria-pressed', String(v)); $('solid').setAttribute('aria-pressed', String(!v)); render(); }
$('wire').onclick = () => setWire(true);
$('solid').onclick = () => setWire(false);
for (const b of document.querySelectorAll('[data-view]'))
    b.onclick = () => { const views = { front: [0, 0], top: [0, Math.PI / 2], iso: [.65, .35] }; [viewport.camera.yaw, viewport.camera.pitch] = views[b.dataset.view]; $('view-label').textContent = b.dataset.view + ' view · Orthographic'; render(); };
$('fit').onclick = () => { const b = bounds(doc); viewport.camera.zoom = clamp(4.5 / b.size, .15, 6); let c = viewport.cameraPoint(b.center); viewport.scale = Math.min(viewport.width, viewport.height) * .15 * viewport.camera.zoom; viewport.camera.pan = [-c[0] * viewport.scale, c[1] * viewport.scale]; render(); };
function replace(d) { commit(() => { doc = d; selected = doc.objects[0]?.id; }); viewport.camera = { yaw: .65, pitch: .35, zoom: 1, pan: [0, 0] }; ui(); }
$('starter').onclick = () => { if (!dirty || confirm('Replace this scene with the starter study? You can undo this.'))
    replace(starter()); };
$('new').onclick = () => { if (!dirty || confirm('Start a new scene? You can undo this.'))
    replace({ format: 'kata-formyard', version: 1, name: 'Untitled scene', objects: [] }); };
$('save').onclick = () => { download('my-scene.formyard', JSON.stringify(doc, null, 2)); dirty = false; status('Project downloaded. Keep it somewhere safe.'); };
$('export').onclick = () => { download('formyard-scene.obj', exportOBJ(meshes(doc).filter(o => !o.hidden)), 'text/plain'); status('OBJ downloaded · geometry only, no materials.'); };
$('open').onclick = () => $('file').click();
$('file').onchange = async () => { const f = $('file').files[0]; $('file').value = ''; if (!f)
    return; try {
    if (f.size > 1024 * 1024)
        throw Error('Project files must be under 1 MB.');
    const d = validate(JSON.parse(await f.text()));
    if (dirty && !confirm('Replace this scene with the opened project? You can undo this.'))
        return;
    replace(d);
    status('Project opened.');
}
catch (e) {
    status('Could not open: ' + e.message);
} };
let drag = null;
const canvas = $('viewport');
canvas.oncontextmenu = e => e.preventDefault();
canvas.onpointerdown = e => { if (e.button !== 0 && e.button !== 2)
    return; canvas.focus(); canvas.setPointerCapture(e.pointerId); let rect = canvas.getBoundingClientRect(); drag = { x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, pan: e.shiftKey || e.button === 2, hit: viewport.hit(e.clientX - rect.left, e.clientY - rect.top) }; };
canvas.onpointermove = e => { if (!drag)
    return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (drag.pan) {
    viewport.camera.pan[0] += dx;
    viewport.camera.pan[1] += dy;
}
else {
    viewport.camera.yaw += dx * .008;
    viewport.camera.pitch = clamp(viewport.camera.pitch + dy * .008, -Math.PI / 2, Math.PI / 2);
} drag.x = e.clientX; drag.y = e.clientY; render(); };
canvas.onpointerup = e => { if (drag && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 5 && drag.hit) {
    selected = drag.hit.object.id;
    ui();
} drag = null; };
canvas.onpointercancel = () => drag = null;
canvas.onwheel = e => { e.preventDefault(); viewport.camera.zoom = clamp(viewport.camera.zoom * Math.exp(-e.deltaY * .001), .15, 6); render(); };
document.addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test(document.activeElement.tagName))
    return; if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    $(e.shiftKey ? 'redo' : 'undo').click();
}
else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    $('save').click();
}
else if (e.key.toLowerCase() === 'f')
    $('fit').click();
else if (e.key === 'Delete' && selected)
    $('delete').click(); });
ui();
