import assert from "node:assert/strict";
import { test } from "node:test";
import { availableCommands, optionName, parseSlashCommand, SLASH_COMMANDS, slashOptions, slashQuery } from "./slash-commands.ts";
import { en } from "./i18n.ts";

const ALL = SLASH_COMMANDS.map((command) => command.id);
const names = (options) => options.map((option) => `${option.kind}:${optionName(option)}`);

test("every command has a name and English copy, and the six are there", () => {
  assert.deepEqual(ALL, ["new", "model", "computer", "usage", "skills", "stop"]);
  for (const command of SLASH_COMMANDS) {
    assert.match(command.name, /^[a-z0-9-]+$/);
    assert.ok(command.label in en, `${command.label} is in the English table`);
  }
});

test("the list opens only for a bare slash and name", () => {
  assert.equal(slashQuery("/"), "");
  assert.equal(slashQuery("/us"), "us");
  assert.equal(slashQuery("/web-search"), "web-search");
  assert.equal(slashQuery("hello /us"), null);
  assert.equal(slashQuery("/us "), null);
  assert.equal(slashQuery("/Us"), null);
  assert.equal(slashQuery(""), null);
});

test("only the commands the chat can run now are offered, then the skills", () => {
  const skills = [{ name: "summarise", description: "" }, { name: "standup", description: "" }];
  assert.deepEqual(names(slashOptions("/", { commands: ["new", "usage"], skills })), ["command:new", "command:usage", "skill:summarise", "skill:standup"]);
  assert.deepEqual(names(slashOptions("/s", { commands: ALL, skills })), ["command:skills", "command:stop", "skill:summarise", "skill:standup"]);
  assert.deepEqual(names(slashOptions("/st", { commands: ["new"], skills })), ["skill:standup"]);
  assert.deepEqual(slashOptions("/zz", { commands: ALL, skills }), []);
  assert.deepEqual(slashOptions("plain text", { commands: ALL, skills }), []);
});

test("a name typed in full comes first", () => {
  const skills = [{ name: "stop-loss", description: "" }, { name: "sto", description: "" }];
  assert.deepEqual(names(slashOptions("/sto", { commands: ALL, skills })), ["skill:sto", "command:stop", "skill:stop-loss"]);
  assert.deepEqual(names(slashOptions("/stop", { commands: ALL, skills })), ["command:stop", "skill:stop-loss"]);
});

test("a skill with a command's name wins, even when it cannot be picked now", () => {
  const usage = { name: "usage", description: "Explain usage" };
  assert.deepEqual(names(slashOptions("/usa", { commands: ALL, skills: [usage] })), ["skill:usage"]);
  // Three skills already chosen: the list offers no skills, and the clashing command stays hidden.
  assert.deepEqual(names(slashOptions("/usa", { commands: ALL, skills: [], skillNames: ["usage"] })), []);
  assert.deepEqual(availableCommands(ALL, ["usage", "new"]).map((command) => command.id), ["model", "computer", "skills", "stop"]);
});

test("a typed command runs only as the whole message, when available and not a skill", () => {
  assert.equal(parseSlashCommand("/usage", ALL), "usage");
  assert.equal(parseSlashCommand("  /stop \n", ALL), "stop");
  assert.equal(parseSlashCommand("/usage last month", ALL), null);
  assert.equal(parseSlashCommand("/stop", ["new"]), null);
  assert.equal(parseSlashCommand("/usage", ALL, ["usage"]), null);
  assert.equal(parseSlashCommand("/unknown", ALL), null);
  assert.equal(parseSlashCommand("usage", ALL), null);
});
