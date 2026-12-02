/* 本地文件加密：AES-256-GCM + PBKDF2(SHA-256, 200k, 16B salt)
   容器格式见 README；全程无网络请求。 */
(function () {
  const ITERS = 200000;
  const enc = new TextEncoder();
  const dec = new TextDecoder();

  const $ = (id) => document.getElementById(id);
  const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

  const support = window.crypto && window.crypto.subtle;
  $('support').textContent = support ? 'WebCrypto 可用' : '当前浏览器不支持 WebCrypto';
  $('support').className = 'badge ' + (support ? 'ok' : 'bad');

  async function deriveKey(password, salt) {
    const base = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey(
      { name: 'PBKDF2', salt, iterations: ITERS, hash: 'SHA-256' },
      base,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt']
    );
  }

  async function encrypt(file, password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveKey(password, salt);
    const plain = await file.arrayBuffer();
    const cipher = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, plain);
    return {
      v: 1,
      alg: 'AES-256-GCM',
      kdf: { name: 'PBKDF2', hash: 'SHA-256', iters: ITERS, salt: b64(salt) },
      iv: b64(iv),
      name: file.name,
      type: file.type || 'application/octet-stream',
      size: file.size,
      data: b64(cipher)
    };
  }

  async function decrypt(container, password) {
    const salt = unb64(container.kdf.salt);
    const iv = unb64(container.iv);
    const key = await deriveKey(password, salt);
    // 口令错或数据被改，这里会直接抛错——GCM 自带完整性校验
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, unb64(container.data));
    return new Blob([plain], { type: container.type || 'application/octet-stream' });
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  const human = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(2) + ' MB');

  // ---------------- 加密 ----------------
  let encFile = null;
  const dropEnc = $('dropEnc'), fileEnc = $('fileEnc');
  dropEnc.addEventListener('click', () => fileEnc.click());
  dropEnc.addEventListener('dragover', (e) => { e.preventDefault(); dropEnc.classList.add('over'); });
  dropEnc.addEventListener('dragleave', () => dropEnc.classList.remove('over'));
  dropEnc.addEventListener('drop', (e) => {
    e.preventDefault(); dropEnc.classList.remove('over');
    if (e.dataTransfer.files[0]) setEnc(e.dataTransfer.files[0]);
  });
  fileEnc.addEventListener('change', () => fileEnc.files[0] && setEnc(fileEnc.files[0]));
  function setEnc(f) {
    encFile = f;
    $('nameEnc').textContent = f.name + ' · ' + human(f.size);
    $('metaEnc').textContent = '';
  }

  $('doEnc').addEventListener('click', async () => {
    const pw = $('pwEnc').value;
    const meta = $('metaEnc');
    meta.className = 'meta';
    if (!encFile) return (meta.textContent = '先选一个文件');
    if (pw.length < 8) return (meta.textContent = '口令至少 8 位');
    const t0 = performance.now();
    try {
      const box = await encrypt(encFile, pw);
      const blob = new Blob([JSON.stringify(box)], { type: 'application/json' });
      download(blob, encFile.name + '.encx');
      meta.textContent = `完成 · ${human(blob.size)} · ${Math.round(performance.now() - t0)} ms`;
    } catch (err) {
      meta.textContent = '加密失败：' + err.message;
    }
  });

  // ---------------- 解密 ----------------
  let decData = null;
  const dropDec = $('dropDec'), fileDec = $('fileDec');
  dropDec.addEventListener('click', () => fileDec.click());
  dropDec.addEventListener('dragover', (e) => { e.preventDefault(); dropDec.classList.add('over'); });
  dropDec.addEventListener('dragleave', () => dropDec.classList.remove('over'));
  dropDec.addEventListener('drop', (e) => {
    e.preventDefault(); dropDec.classList.remove('over');
    if (e.dataTransfer.files[0]) readDec(e.dataTransfer.files[0]);
  });
  fileDec.addEventListener('change', () => fileDec.files[0] && readDec(fileDec.files[0]));
  async function readDec(f) {
    try {
      decData = JSON.parse(await f.text());
      $('nameDec').textContent = (decData.name || '未知文件') + ' · ' + human(decData.size || 0);
      $('metaDec').textContent = '';
    } catch (e) {
      decData = null;
      $('metaDec').textContent = '这不是有效的 .encx 文件';
    }
  }

  $('doDec').addEventListener('click', async () => {
    const pw = $('pwDec').value;
    const meta = $('metaDec');
    meta.className = 'meta';
    if (!decData) return (meta.textContent = '先选一个 .encx 文件');
    if (!pw) return (meta.textContent = '请输入口令');
    meta.textContent = '解密中…';
    try {
      const blob = await decrypt(decData, pw);
      download(blob, decData.name || 'decrypted.bin');
      meta.textContent = '完成 · ' + human(blob.size);
    } catch (err) {
      // 不区分「口令错误」与「数据被篡改」，避免泄露信息
      meta.className = 'meta err';
      meta.textContent = '解密失败：口令不对，或文件已被修改';
    }
  });

  // ---------------- 自检 ----------------
  function row(state, title, detail) {
    const li = document.createElement('li');
    li.className = state;
    li.innerHTML = `<b>${state === 'pass' ? 'PASS' : 'FAIL'}</b><span>${title}</span><small>${detail || ''}</small>`;
    $('tests').appendChild(li);
  }

  $('runTest').addEventListener('click', async () => {
    $('tests').innerHTML = '';
    $('testMeta').textContent = '运行中…';
    let pass = 0, total = 0;
    const run = async (title, fn) => {
      total++;
      try { const d = await fn(); pass++; row('pass', title, d || ''); }
      catch (e) { row('fail', title, e.message); }
    };

    const text = '季度评审材料 · 第 3 版\n含中文与换行，用于验证编码。';
    const file = new File([text], '季度材料.txt', { type: 'text/plain' });

    let box;
    await run('往返一致：加密后再解密，内容完全相同', async () => {
      box = await encrypt(file, 'demo-password');
      const back = await decrypt(box, 'demo-password');
      const same = (await back.text()) === text;
      if (!same) throw new Error('内容不一致');
      return human(JSON.stringify(box).length);
    });

    await run('错误口令必须失败', async () => {
      try { await decrypt(box, 'wrong-password'); }
      catch (e) { return 'GCM 校验拦截'; }
      throw new Error('竟然解开了');
    });

    await run('篡改密文必须被发现', async () => {
      const copy = JSON.parse(JSON.stringify(box));
      const raw = unb64(copy.data);
      raw[0] = raw[0] ^ 0xff;
      copy.data = b64(raw);
      try { await decrypt(copy, 'demo-password'); }
      catch (e) { return '完整性校验生效'; }
      throw new Error('篡改未被发现');
    });

    await run('每条消息独立盐与 IV', async () => {
      const b2 = await encrypt(file, 'demo-password');
      if (b2.kdf.salt === box.kdf.salt) throw new Error('salt 重复');
      if (b2.iv === box.iv) throw new Error('iv 重复');
      return 'salt/iv 均不同';
    });

    await run('中文文件名保留', async () => {
      const b3 = await encrypt(file, 'demo-password');
      if (b3.name !== '季度材料.txt') throw new Error(b3.name);
      return b3.name;
    });

    $('testMeta').textContent = `${pass}/${total} 通过`;
    $('testMeta').className = 'meta ' + (pass === total ? 'ok' : 'err');
  });
})();
