const { start } = require("./ortam.cjs");
start({ name: "duman", storage: { "uph.demo": true } }).then(async (t) => {
  await t.shot("/tmp/ekipman-e2e/duman-ev.png");
  console.log(await t.js(`document.body.innerText`));
  console.log(JSON.stringify(t.messages, null, 1));
  t.app.exit(0);
}).catch((e) => { console.error(e); process.exit(1); });
