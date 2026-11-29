const fs = require('fs-extra')
const path = require('path')
const sharp = require('sharp')
const png2icons = require('png2icons')
const ppconfig = require('./ppconfig.json')

// 给图片添加圆角并添加 padding
const createIcon = async (inputPath, tempOutputPath, icnsOutputPath) => {
    sharp(inputPath)
        .resize({
            width: 1024,
            height: 1024,
            fit: 'contain',
            background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .composite([
            {
                input: Buffer.from(
                    `<svg><rect x="0" y="0" width="1024" height="1024" rx="250" ry="250" /></svg>`
                ),
                blend: 'dest-in',
            },
        ])
        .extend({
            top: 120,
            bottom: 120,
            left: 120,
            right: 120,
            background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .toFile(tempOutputPath)
        .then(() => {
            console.log('Image processing complete with rounded corners and padding.')
            fs.readFile(tempOutputPath, (err, data) => {
                if (err) {
                    console.error('Error reading processed PNG file:', err)
                    return
                }
                const icnsBuffer = png2icons.createICNS(data, 1, 0)
                if (icnsBuffer) {
                    fs.writeFile(icnsOutputPath, icnsBuffer, (writeErr) => {
                        if (writeErr) {
                            console.error('Error writing ICNS file:', writeErr)
                        } else {
                            console.log('ICNS file created successfully:', icnsOutputPath)
                            fs.remove(tempOutputPath)
                        }
                    })
                } else {
                    console.error('Failed to convert PNG to ICNS.')
                }
            })
        })
        .catch((err) => {
            console.error('Error during image processing:', err)
        })
}

const updateBuildYml = () => {
    console.log('updateBuildYml in pakeplus......')
}

const isAlphanumeric = (showName) => {
    const regex = /^[a-zA-Z0-9]+$/
    return regex.test(showName)
}

const updateCargoToml = async (name, version, author, desc, debug, single, proxyUrl) => {
    console.log('updateCargoToml......')
    const cargoTomlPath = path.join(__dirname, '../src-tauri/Cargo.toml')
    const cargoToml = fs.readFileSync(cargoTomlPath, 'utf-8')
    let features = '"protocol-asset"'
    if (debug) features += ', "devtools"'
    if (proxyUrl) features += ', "macos-proxy"'
    let newCargoToml = cargoToml
        .replace('PakePlus', name)
        .replace('0.0.1', version)
        .replace('1024xiaoshen', author)
        .replace('Project Desc', desc)
        .replace('"protocol-asset"', features)
    if (single) {
        newCargoToml = newCargoToml.replace(
            'tauri-plugin-store = "2.0.0"',
            'tauri-plugin-store = "2.0.0"\ntauri-plugin-single-instance = "2.3.7"'
        )
    }
    fs.writeFileSync(cargoTomlPath, newCargoToml)
    console.log('updateCargoToml success')
}

const updateTauriConfig = (showName, version, id, tauriApi) => {
    console.log('updateTauriConfig......')
    const tauriConfigPath = path.join(__dirname, '../src-tauri/tauri.conf.json')
    const tauriConfig = fs.readFileSync(tauriConfigPath, 'utf-8')
    const ascii = isAlphanumeric(showName)
    const newTauriConfig = tauriConfig
        .replace('PakePlus', showName)
        .replace('0.0.1', version)
        .replace('com.pakeplus.web', id)
        .replace(
            '"targets": "all"',
            ascii ? '"targets": "all"' : '"targets": ["deb", "appimage", "nsis", "app", "dmg"]'
        )
        .replace(
            '"withGlobalTauri": true',
            tauriApi ? '"withGlobalTauri": true' : '"withGlobalTauri": false'
        )
    fs.writeFileSync(tauriConfigPath, newTauriConfig)
    console.log('updateTauriConfig success')
}

// 密码锁页面：根据锁模式/密码/标题等替换占位符
const updatePPPwdHtml = (lock, winConfig, isHtml) => {
    console.log('updatePPPwdHtml......')
    const indexHtmlPath = path.join(__dirname, '../src/pppwd.html')
    let indexHtml = fs.readFileSync(indexHtmlPath, 'utf-8')
    const targetUrl = isHtml ? './index.html' : winConfig.url
    const mode = lock && lock.enabled ? lock.mode : 'none'
    const hours = Number(lock && lock.hours) || 4

    const repl = (placeholder, value) => {
        indexHtml = indexHtml.split(placeholder).join(value == null ? '' : String(value))
    }
    repl('__LOCK_MODE__', mode)
    repl('__LOCK_HOURS__', hours)
    repl('__TARGET_URL__', targetUrl)
    repl('__PWD__', lock && lock.password ? lock.password : '123456')
    repl('__TITLE__', (lock && lock.title) || '请输入密码')
    repl('__BTN__', (lock && lock.btn) || '确定')
    repl('__PLACE__', (lock && lock.place) || '请输入密码')
    repl('__TIP__', (lock && lock.tip) || '')
    repl('__ERROR__', (lock && lock.error) || '密码错误')
    repl('__STYLE__', (lock && lock.style) || 'flat')
    repl('__THEME__', (lock && lock.theme) || 'dark')

    fs.writeFileSync(indexHtmlPath, indexHtml)
    console.log('updatePPPwdHtml success')
}

const updateInitRs = (isHtml, lock, winState, winConfig, disableCache) => {
    console.log('updateInitRs......')
    const initRsPath = path.join(__dirname, '../src-tauri/src/utils/init.rs')
    const initRs = fs.readFileSync(initRsPath, 'utf-8')
    winConfig.label = 'main'
    winConfig.visible = false
    const lockEnabled = !!(lock && lock.enabled && lock.mode !== 'none')
    if (lockEnabled) {
        winConfig.url = 'pppwd.html'
    } else if (isHtml) {
        winConfig.url = 'index.html'
    } else {
        console.log('use winConfig url')
    }
    console.log('update init.rs winConfig', winConfig)
    const newInitRs = initRs
        .replace('{"url": "index.html"}', JSON.stringify(winConfig))
        .replace('if true {', winState ? 'if true {' : 'if false {')
        .replace(
            'const PP_DISABLE_CACHE: bool = false;',
            `const PP_DISABLE_CACHE: bool = ${disableCache ? 'true' : 'false'};`
        )
    fs.writeFileSync(initRsPath, newInitRs)
    console.log('updateInitRs success')
}

const updateLibRs = (single) => {
    console.log('updateLibRs......')
    if (!single) {
        console.log('single is false, skip updateLibRs')
        return
    }
    const libRsPath = path.join(__dirname, '../src-tauri/src/lib.rs')
    const libRs = fs.readFileSync(libRsPath, 'utf-8')
    const newLibRs = libRs.replace(
        '.plugin(tauri_plugin_store::Builder::default().build())',
        `.plugin(tauri_plugin_store::Builder::default().build())
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
                utils::init::show_window(app);
            }))
        `
    )
    fs.writeFileSync(libRsPath, newLibRs)
    console.log('updateLibRs success')
}

// 权限：文件访问开关 -> 调整 capabilities 里的 fs 作用域
const applyFilePermission = (perms) => {
    console.log('applyFilePermission......')
    const capPath = path.join(__dirname, '../src-tauri/capabilities/default.json')
    const cap = JSON.parse(fs.readFileSync(capPath, 'utf-8'))
    const allowAll = perms.fileAccess !== false
    cap.permissions = cap.permissions.map((item) => {
        if (typeof item === 'object' && item && item.identifier === 'fs:scope') {
            item.allow = allowAll
                ? [{ path: '**/*' }, { path: 'asset://localhost/**' }]
                : [{ path: 'asset://localhost/**' }]
        }
        return item
    })
    fs.writeFileSync(capPath, JSON.stringify(cap, null, 4))
    console.log('applyFilePermission success, fileAccess =', allowAll)
}

// 把权限/外部链接策略注入 webview 初始化脚本（custom.js）
const injectPolicyScript = (perms, externalLink, disableCache) => {
    console.log('injectPolicyScript......')
    const customPath = path.join(__dirname, '../src-tauri/data/custom.js')
    let custom = fs.readFileSync(customPath, 'utf-8')
    const start = '/* PP-POLICY-START */'
    const end = '/* PP-POLICY-END */'
    const before = custom.split(start)[0] || custom
    const block = `${start}
(function () {
  var PERM = {
    camera: ${perms.camera !== false},
    microphone: ${perms.microphone !== false},
    notification: ${perms.notification !== false},
    disableCache: ${!!disableCache}
  };
  var EXT_LINK = ${JSON.stringify(externalLink || 'app')};

  // 摄像头 / 麦克风：未授权时拦截取流
  if (!PERM.camera || !PERM.microphone) {
    try {
      if (navigator.mediaDevices) {
        navigator.mediaDevices.getUserMedia = function () {
          return Promise.reject(new Error('Permission denied'));
        };
      }
    } catch (e) {}
  }
  // 通知：未授权时屏蔽 Notification
  if (!PERM.notification) {
    try { Object.defineProperty(window, 'Notification', { get: function () { return undefined; } }); } catch (e) {}
  }

  // 禁用缓存：fetch 请求不读不写 HTTP 缓存（启动时 Rust 侧再清空缓存目录）
  if (PERM.disableCache) {
    try {
      var origFetch = window.fetch;
      if (typeof origFetch === 'function') {
        window.fetch = function (input, init) {
          init = init || {};
          init.cache = 'no-store';
          return origFetch.call(this, input, init);
        };
      }
    } catch (e) {}
  }

  function invokeOpen(url) {
    try {
      if (window.__TAURI__ && window.__TAURI__.core && window.__TAURI__.core.invoke) {
        window.__TAURI__.core.invoke('open_url', { url: url });
        return;
      }
    } catch (e) {}
    var a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }

  function handleExternal(e) {
    var a = e.target.closest ? e.target.closest('a') : null;
    if (!a || !a.href) return;
    var baseBlank = document.querySelector('head base[target="_blank"]');
    if (a.target === '_blank' || baseBlank) {
      e.preventDefault();
      if (EXT_LINK === 'browser') invokeOpen(a.href);
      else location.href = a.href;
    }
  }

  window.open = function (url) {
    if (EXT_LINK === 'browser') invokeOpen(url);
    else location.href = url;
  };
  document.addEventListener('click', handleExternal, { capture: true });
})();
${end}`
    fs.writeFileSync(customPath, before.trimEnd() + '\n' + block + '\n')
    console.log('injectPolicyScript success, externalLink =', externalLink)
}

const setGithubEnv = (name, version, pubBody) => {
    console.log('setGithubEnv......')
    const envPath = process.env.GITHUB_ENV
    if (!envPath) {
        console.error('GITHUB_ENV is not defined')
        return
    }
    try {
        const entries = { NAME: name, VERSION: version, PUBBODY: pubBody }
        for (const [key, value] of Object.entries(entries)) {
            if (value !== undefined) fs.appendFileSync(envPath, `${key}=${value}\n`)
        }
        console.log('✅ Environment variables written to GITHUB_ENV')
        console.log(fs.readFileSync(envPath, 'utf-8'))
    } catch (err) {
        console.error('❌ Failed to parse config or write to GITHUB_ENV:', err)
    }
    console.log('setGithubEnv success')
}

const main = async () => {
    const d = ppconfig.desktop || {}
    const {
        iconPath, tempPath, icnsPath,
        name, version, desc, debug, showName, id, tauriApi,
        pubBody, isHtml, single, state, author,
    } = d
    const win = d.window || {}
    const perms = Object.assign({}, d.permissions || {})
    // 兼容统一权限目录：相册 / 存储 关闭时回收文件访问权限
    if (perms.storage === false || perms.photos === false) perms.fileAccess = false
    else if (perms.fileAccess === undefined) perms.fileAccess = true
    const externalLink = d.externalLink || 'app'
    const disableCache = !!perms.disableCache
    const lock = d.lock || {}

    const winConfig = ppconfig.more.windows || {}
    // 窗口尺寸 / 是否可缩放
    if (win.width) winConfig.width = Number(win.width) || winConfig.width
    if (win.height) winConfig.height = Number(win.height) || winConfig.height
    if (typeof win.resizable === 'boolean') winConfig.resizable = win.resizable

    console.log('iconPath, tempPath, icnsPath', iconPath, tempPath, icnsPath)
    const inputPath = path.join(__dirname, iconPath)
    const tempOutputPath = path.join(__dirname, tempPath)
    const icnsOutputPath = path.join(__dirname, icnsPath)

    await createIcon(inputPath, tempOutputPath, icnsOutputPath)
    updatePPPwdHtml(lock, winConfig, isHtml)
    updateCargoToml(name, version, author, desc, debug, single, winConfig.proxyUrl)
    updateTauriConfig(showName, version, id, tauriApi)
    updateInitRs(isHtml, lock, state, winConfig, disableCache)
    updateLibRs(single)
    applyFilePermission(perms)
    injectPolicyScript(perms, externalLink, disableCache)
    setGithubEnv(name, version, pubBody)
}

;(async () => {
    try {
        console.log('🚀 worker start')
        await main()
        console.log('🚀 worker end')
    } catch (error) {
        console.error('❌ Worker Error:', error)
    }
})()
