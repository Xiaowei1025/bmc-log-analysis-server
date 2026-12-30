// Locally bundled @github/markdown-toolbar-element 2.2.3 and lucide-static 0.468.0.
import './vendor/markdown-toolbar.js';

const icons = {bold:'bold', italic:'italic', unordered:'list', ordered:'list-ordered',
  quote:'text-quote', code:'code-xml', link:'link', table:'table', image:'image',
  hr:'minus', clear:'eraser', heading:'heading-2'};

for (const block of document.querySelectorAll('.case-editor-block')) {
  const bar = block.querySelector('.rich-toolbar');
  const rich = block.querySelector('.case-rich-editor');
  const md = block.querySelector('textarea.case-markdown-input');
  if (!bar || !rich || !md) continue;
  const commands = {};
  function decorate(button, icon, label) {
    button.title = label;
    button.setAttribute('aria-label', label);
    const glyph = document.createElement('span');
    glyph.style.maskImage = 'url(/static/vendor/lucide/' + icon + '.svg)';
    glyph.className = 'doc-icon';
    button.replaceChildren(glyph);
  }
  for (const button of bar.querySelectorAll('button')) {
    const key = button.dataset.editorCommand || button.dataset.toolEditorCommand;
    if (!icons[key]) continue;
    commands[key] = button;
    decorate(button, icons[key], button.title || button.textContent);
  }
  function action(icon, title, fn) {
    const button = document.createElement('button');
    button.type = 'button';
    decorate(button, icon, title);
    button.addEventListener('mousedown', e => e.preventDefault());
    button.addEventListener('click', fn);
    return button;
  }
  const editor = () => rich.hidden ? md : rich;
  const execute = (cmd, value) => {
    editor().focus();
    document.execCommand(cmd, false, value);
    editor().dispatchEvent(new Event('input', {bubbles:true}));
  };
  const styles = document.createElement('select');
  styles.setAttribute('aria-label','段落样式');
  for (const [tag, label] of Object.entries({p:'正文',h1:'标题 1',h2:'标题 2',h3:'标题 3'}))
    styles.add(new Option(label, tag));
  let range;
  styles.addEventListener('mousedown', () => {
    const selection = getSelection();
    range = selection.rangeCount && rich.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : null;
  });
  styles.onchange = () => {
    const tag = styles.value;
    if (!rich.hidden) {
      rich.focus();
      if (range) { getSelection().removeAllRanges(); getSelection().addRange(range); }
      execute('formatBlock', tag);
    } else {
      const start = md.value.lastIndexOf('\n', md.selectionStart - 1) + 1;
      const end = md.value.indexOf('\n', md.selectionEnd);
      const line = md.value.slice(start, end < 0 ? undefined : end);
      md.setSelectionRange(start,start+line.length);
      const prefix = tag === 'p' ? '' : '#'.repeat(Number(tag[1]))+' ';
      execute('insertText', line.replace(/^(?:#{1,6} )?/gm,prefix));
    }
  };
  const github = document.createElement('markdown-toolbar');
  github.setAttribute('for',md.id);
  github.setAttribute('data-no-focus','');
  const task = action('square-check','任务清单',()=>{});
  task.dataset.mdButton = 'task-list';
  github.append(task);
  commands.ordered.after(github);
  for (const [key, name] of Object.entries({bold:'bold',quote:'quote',unordered:'unordered-list',ordered:'ordered-list'})) {
    const proxy = document.createElement('button');
    proxy.type='button';
    proxy.hidden=true;
    proxy.dataset.mdButton=name;
    github.append(proxy);
    commands[key].addEventListener('click',event=>{
      if (!rich.hidden || md.selectionStart===md.selectionEnd) return;
      event.stopPropagation();
      proxy.click();
    });
  }
  bar.prepend(action('undo-2','撤销',()=>execute('undo')),action('redo-2','重做',()=>execute('redo')),styles);
  for (const key of ['bold','unordered','link','clear']) commands[key].classList.add('group-start');
  const zoom = action('maximize','专注编辑 · Esc 退出',()=>{
    if (document.fullscreenElement) document.exitFullscreen();
    else block.requestFullscreen().catch(()=>{ zoom.title='浏览器不支持全屏'; });
  });
  if (document.fullscreenEnabled) bar.append(zoom);
  const count = document.createElement('small');
  count.className='doc-count';
  bar.after(count);
  function refresh() {
    github.hidden = !rich.hidden;
    if (rich.hidden) {
      commands.bold.removeAttribute('aria-pressed');
      commands.italic.removeAttribute('aria-pressed');
      if (document.activeElement !== styles) {
        const line = md.value.slice(md.value.lastIndexOf('\n',md.selectionStart-1)+1);
        const match = /^(#{1,3}) /.exec(line);
        styles.value = match ? 'h'+match[1].length : 'p';
      }
    }
    const text = rich.hidden ? md.value.replace(/!\[[^\]]*\]\(data:[^)]+\)/g,'') : rich.innerText;
    count.textContent = text.replace(/\s/g,'').length.toLocaleString() + ' 字符 · Ctrl / ⌘ + B 加粗';
  }
  block.addEventListener('input',event => { if (event.target !== styles) refresh(); });
  md.addEventListener('click',refresh);
  md.addEventListener('keyup',refresh);
  new MutationObserver(refresh).observe(rich,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('selectionchange',()=>{
    if (rich.hidden || !rich.contains(getSelection().anchorNode)) return;
    for (const key of ['bold','italic']) commands[key].setAttribute('aria-pressed',String(document.queryCommandState(key)));
    const tag = document.queryCommandValue('formatBlock').toLowerCase();
    styles.value = ['h1','h2','h3'].includes(tag) ? tag : 'p';
  });
  refresh();
}
