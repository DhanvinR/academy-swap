import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { connect } from "../scripts/local-db.mjs";
const { db, rpc, auth } = await connect();
const tokens = {};
const random = () => randomBytes(32).toString("hex");
for (const id of ["a", "b", "c"]) {
  const account = { handle: "local-test-" + id, credential: random() };
  const first = await auth({ ...account, mode: "register" });
  assert.match(first.session, /^[a-f0-9]{64}$/);
  assert.equal((await rpc(first.session)).me, null);
  await assert.rejects(() =>
    auth({
      ...account,
      mode: "register",
      handle: account.handle.toUpperCase(),
    }),
  );
  await rpc(first.session, { action: "logout" });
  await assert.rejects(() => rpc(first.session));
  assert.ok(
    (await auth({ ...account, mode: "login", credential: random() })).error,
  );
  const login = await auth({
    ...account,
    mode: "login",
    handle: account.handle.toUpperCase(),
  });
  assert.notEqual(first.session, login.session);
  tokens[id] = login.session;
}
assert.ok(
  !(
    "error" in
    (await auth({
      handle: "limit-test",
      mode: "register",
      credential: random(),
    }))
  ),
);
for (let i = 0; i < 5; i++)
  assert.match(
    (await auth({ handle: "limit-test", mode: "login", credential: random() }))
      .error,
    /incorrect/,
  );
assert.match(
  (await auth({ handle: "limit-test", mode: "login", credential: random() }))
    .error,
  /attempts/,
);
for (const tbl of ["accounts", "sessions", "people", "messages"])
  await assert.rejects(() => db.query("select * from academy_private." + tbl));
console.log(
  "PASS username uniqueness, sign-in, throttling, sign-out, private tables",
);
async function run(name, body, expected = 200, path = "") {
  const action =
    body || (path ? { action: "chat", id: path.split("=")[1] } : {});
  const execute = () => rpc(tokens[name] || "missing", action);
  if (expected !== 200) {
    await assert.rejects(execute);
    return;
  }
  const result = await execute();
  assert.ok(!JSON.stringify(result).includes("key_hash"));
  assert.ok(
    !Object.values(tokens).some((k) => JSON.stringify(result).includes(k)),
  );
  return result;
}
await assert.rejects(() => db.query("select * from academy_private.people"));
await assert.rejects(() => rpc(randomBytes(32).toString("hex")));
const profile = (name, academy, destinations) => ({
  name,
  contactMethod: "Email",
  contact: name + "@site.test",
  academy,
  destinations,
  action: "profile",
});
async function setup(name, from, to) {
  const obj = await run(name, profile(name, from, [to]));
  return obj.me;
}
const send = (name, { id, updated }, code) =>
  run(name, { action: "request", id, version: updated }, code);
const read = (name, id) => run(name, undefined, 200, "?chat=" + id);
const created = [];
try {
  await run(null, undefined, 401);
  await run("a", profile("a", "Fake", ["Mayo"]), 409);
  await run("a", profile("a", "Mayo", ["Mayo"]), 409);
  console.log("PASS anonymous access and invalid placements rejected");
  await run(
    "a",
    {
      ...profile("a", "Mayo", ["Sligo"]),
      contactMethod: "Instagram",
      contact: "<img>",
    },
    409,
  );
  await run("a", {
    ...profile("a", "Mayo", ["Sligo"]),
    contactMethod: "WhatsApp",
    contact: "+353 87 111 1111",
  });
  await run("a", {
    ...profile("a", "Mayo", ["Sligo"]),
    contactMethod: "In-app chat",
    contact: "",
  });
  await run("a", { action: "delete_account" }, 409);
  const a = await setup("a", "Sligo", "Mayo");
  created.push("a");
  const b = await setup("b", "Mayo", "Sligo");
  created.push("b");
  const c = await setup("c", "Sligo", "Mayo");
  created.push("c");
  assert.ok(!JSON.stringify((await run("a")).listings).includes("site.test"));
  assert.ok(!JSON.stringify((await run("a")).listings).includes("local-test-"));
  assert.ok(
    (await run("a", { action: "save", id: b.id })).saved.includes(b.id),
  );
  assert.ok(
    !(await run("a", { action: "unsave", id: b.id })).saved.includes(b.id),
  );
  console.log("PASS profiles, private account details and saved placements");
  await send("a", a, 409);
  await send("a", c, 409);
  let r = (await send("a", b)).offers[0];
  await send("b", a, 409);
  await send("a", b, 409);
  await run("a", { action: "accept", id: r.id }, 409);
  await run("c", { action: "accept", id: r.id }, 409);
  await run("b", { action: "withdraw", id: r.id }, 409);
  await run("b", profile("b", "Ballinasloe", ["Letterkenny"]), 409);
  await run("b", { action: "message", id: r.id, body: "premature" }, 409);
  assert.ok((await run("b")).offers[0].incoming);
  await run("a", { action: "withdraw", id: r.id });
  assert.equal((await run("b")).offers.length, 0);
  console.log(
    "PASS sender withdrawal, recipient permissions and duplicate prevention",
  );
  r = (await send("a", b)).offers[0];
  const r2 = (await send("c", b)).offers[0];
  const both = await run("b");
  assert.equal(both.offers.length, 2);
  assert.ok(both.offers.every((o) => !("contact" in o.other)));
  assert.equal(both.me.contact, "b@site.test");
  const accept = await run("b", { action: "accept", id: r.id });
  assert.equal(
    accept.offers.find((o) => o.id === r.id).other.contact,
    "a@site.test",
  );
  assert.equal((await run("a")).offers[0].other.contact, "b@site.test");
  assert.ok(!("contact" in (await run("c")).offers[0].other));
  console.log(
    "PASS contact details only for the two participants after acceptance",
  );
  assert.equal(accept.offers.filter((o) => o.status === "accepted").length, 1);
  assert.equal(accept.offers.find((o) => o.id === r2.id).status, "closed");
  assert.ok(
    !(await run("c")).listings.some((o) => o.id === b.id || o.id === a.id),
  );
  await run("b", { action: "accept", id: r2.id }, 409);
  await send("c", b, 409);
  await run("a", { action: "remove" }, 409);
  console.log(
    "PASS acceptance hides placements, closes competing requests, prevents double booking",
  );
  await run("a", { action: "message", id: r.id, body: "hello b" });
  assert.equal((await read("b", r.id))[0].body, "hello b");
  assert.equal((await read("b", r.id))[0].mine, false);
  await run("b", { action: "message", id: r.id, body: "hi a" });
  assert.equal((await read("a", r.id))[1].body, "hi a");
  await run("c", undefined, 409, "?chat=" + r.id);
  await run("c", { action: "message", id: r.id, body: "private" }, 409);
  await run("b", { action: "end", id: r.id });
  await run("a", undefined, 409, "?chat=" + r.id);
  console.log(
    "PASS private chat, third-party access blocked and chat ends with swap",
  );
  const back = await send("c", b);
  const retry = back.offers[0];
  await run("b", { action: "decline", id: retry.id });
  assert.equal((await run("c")).offers[0].status, "declined");
  await send("c", b, 409);
  console.log("PASS resending a closed offer and declining a request");
} finally {
  for (const name of created) {
    const active = (await run(name)).offers.find(
      (o) => o.status === "accepted",
    );
    if (active) await run(name, { action: "end", id: active.id });
    await run(name, { action: "remove" });
    assert.equal((await run(name)).username, "local-test-" + name);
    await run(name, { action: "delete_account" });
    await run(name, undefined, 401);
  }
}

await db.close();
