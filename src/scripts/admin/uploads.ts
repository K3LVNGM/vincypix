/** The "Add photos" box: choose or drop files, then watch them go up two at a time. */
import { ApiError, el } from '../dom';
import { ACCEPT } from '../upload';
import { cancel, explain, modal, now } from './ui';

type Options = {
  label: string;
  help: string;
  /** Files that are here already are skipped. */
  skip?: (file: File) => boolean;
  /** Asks something first. Nothing is sent when it gives false. */
  before?: (files: File[]) => Promise<boolean>;
  send: (file: File) => Promise<unknown>;
  /** Runs once at the end, also when some files failed. */
  after: (added: number, skipped: number) => Promise<void>;
};

export function dropBox(o: Options) {
  const input = el('input', { type: 'file', accept: ACCEPT.join(','), multiple: true, className: 'sr', id: 'files', onchange: () => start([...input.files!]) });
  const progress = el('div', { className: 'progress', role: 'status' });
  const box = el('div', { className: 'drop' }, input, el('label', { htmlFor: 'files', className: 'btn' }, o.label), el('p', {}, o.help), progress);
  box.addEventListener('dragover', (e) => {
    e.preventDefault();
    box.classList.add('over');
  });
  box.addEventListener('dragleave', () => box.classList.remove('over'));
  box.addEventListener('drop', (e) => {
    e.preventDefault();
    box.classList.remove('over');
    start([...(e.dataTransfer?.files || [])]);
  });

  async function start(files: File[]) {
    input.value = '';
    if (now.uploading || !files.length) return;
    const failed: { file: File; why: string }[] = [];
    const queue: File[] = [];
    let skipped = 0;
    for (const f of files) {
      if (!ACCEPT.includes(f.type)) failed.push({ file: f, why: 'Only JPG, PNG and WebP photos can be added.' });
      else if (o.skip?.(f)) skipped++;
      else queue.push(f);
    }
    if (queue.length && o.before && !(await o.before(queue))) return;
    const total = queue.length;
    let done = 0;
    let added = 0;
    let stop = '';
    now.uploading = true;
    input.disabled = true;
    box.classList.add('busy');
    const bar = el('i');
    const line = el('p', {}, '');
    progress.replaceChildren(el('div', { className: 'meter' }, bar), line);
    const tick = () => {
      bar.style.width = `${total ? (done / total) * 100 : 100}%`;
      line.textContent = `Adding photo ${Math.min(done + 1, total)} of ${total}. Keep this page open.`;
    };
    if (total) tick();
    const worker = async () => {
      for (let f = queue.shift(); f; f = queue.shift()) {
        if (stop) failed.push({ file: f, why: stop });
        else
          try {
            await o.send(f);
            added++;
          } catch (err) {
            failed.push({ file: f, why: explain(err) });
            if (err instanceof ApiError && ['storage_full', 'signed_out'].includes(err.code)) stop = explain(err);
          }
        done++;
        if (done < total) tick();
      }
    };
    // Two at a time keeps phones responsive and slow connections steady.
    await Promise.all([worker(), worker()]);
    now.uploading = false;
    try {
      await o.after(added, skipped);
    } catch (err) {
      modal('The photos weren’t saved', el('p', {}, explain(err)), el('div', { className: 'btns' }, cancel('Close')));
    }
    input.disabled = false;
    box.classList.remove('busy');
    progress.replaceChildren();
    if (failed.length)
      modal(
        failed.length === 1 ? '1 photo wasn’t added' : `${failed.length} photos weren’t added`,
        el('ul', { className: 'failed' }, ...failed.slice(0, 50).map((f) => el('li', {}, el('b', {}, f.file.name), ` ${f.why}`))),
        o.skip ? el('p', {}, 'To try again, choose the same files. Photos that are already here are skipped.') : '',
        el('div', { className: 'btns' }, cancel('Close')),
      );
  }
  return box;
}
