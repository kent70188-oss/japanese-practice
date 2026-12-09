// 電腦版：連接 Python 後端（pywebview）。手機版建置時會換成 tools/bridge_web.js。
function makeApi(py) {
  return {
    web: false,
    info: () => py.get_app_info(),
    getData: (path) => py.get_data(path),
    kvGet: (name) => py.kv_get(name),
    kvSet: (name, value) => py.kv_set(name, value),
    backupData: () => py.backup_data(),
    importBackupData: (d) => py.import_backup_data(d),
    saveFile: (name, text) => py.save_file(name, text),
    openExternal: (url) => py.open_external(url),
  };
}

export const ready = new Promise((resolve) => {
  if (window.api) return resolve(window.api); // 測試時直接提供
  const done = () => resolve((window.api = makeApi(window.pywebview.api)));
  if (window.pywebview?.api) done();
  else window.addEventListener('pywebviewready', done, { once: true });
});
