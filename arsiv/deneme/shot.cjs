const { app, BrowserWindow } = require("electron"); const fs = require("fs");
require("/home/claude/uph/dist-electron/main.cjs");
const click = (t) => `(()=>{const e=[...document.querySelectorAll('button,[role=tab],label')].filter(b=>b.textContent.trim().startsWith(${JSON.stringify(t)})); const x=e[0]; if(!x) return 'YOK: '+${JSON.stringify(t)}; x.click(); return 'ok'})()`;
const steps = [["home"],["cat","Markalar"],["pad","Mousepad"]];
app.whenReady().then(async () => {
  await new Promise(r => setTimeout(r, 2500)); const w = BrowserWindow.getAllWindows()[0];
  w.webContents.on("console-message", (e) => console.log("CONSOLE", e.message));
  fs.mkdirSync("/home/claude/shots", { recursive: true });
  for (const [n, t] of steps) { if (t) { const r = await w.webContents.executeJavaScript(click(t)); if (r !== "ok") console.log(n, r); } await new Promise(r => setTimeout(r, 700));
    const over = await w.webContents.executeJavaScript(`(()=>{const m=document.querySelector('main');return m.scrollWidth>m.clientWidth+1})()`); if (over) console.log("TASMA", n);
    if(n==="cat") await w.webContents.executeJavaScript("document.querySelector(\"main\").scrollTo(0,99999)"), await new Promise(r=>setTimeout(r,300)); fs.writeFileSync(`/home/claude/shots/${n}.png`, (await w.webContents.capturePage()).toPNG()); }
  app.exit(0);
});
