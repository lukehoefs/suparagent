// The message box's slash commands: "/" opens a list of what the chat can do right now (start a new
// chat, change the model, show the computer, usage or skills, stop the answer) followed by the
// agent's skills. Pure, so node tests load it; the popover is in components/chat/Composer.tsx and the
// actions are wired in components/chat/ChatApp.tsx.
//
// - A command is offered only when the chat can run it (ChatApp passes the ones it has), so a choice
//   never does nothing: no /stop without a running answer, no /computer without a computer.
// - Skill names win: a skill called "usage" means the skill, so the /usage command is hidden while the
//   agent has one (the skill was typed on purpose; the command is one click away in the header).
// - A typed command is run only when it is the whole message ("/usage", spaces around it allowed);
//   "/usage last month" goes to the agent as written, like any other text.

export type SlashCommandId = "new" | "model" | "computer" | "usage" | "skills" | "stop";

export type SlashCommand = {
  id: SlashCommandId;
  // What follows the slash.
  name: string;
  // i18n keys: what it does, short.
  label: string;
};

export const SLASH_COMMANDS: readonly SlashCommand[] = [
  { id: "new", name: "new", label: "composer.slash.new" },
  { id: "model", name: "model", label: "composer.slash.model" },
  { id: "computer", name: "computer", label: "composer.slash.computer" },
  { id: "usage", name: "usage", label: "composer.slash.usage" },
  { id: "skills", name: "skills", label: "composer.slash.skills" },
  { id: "stop", name: "stop", label: "composer.slash.stop" },
];

// The part of a skill this needs (lib/skills.ts SkillSummary).
export type SlashSkill = { name: string; description: string };

export type SlashOption<S extends SlashSkill = SlashSkill> =
  | { kind: "command"; command: SlashCommand }
  | { kind: "skill"; skill: S };

/** The name being typed when the box holds only "/" and a name so far ("/us" gives "us"); else null. */
export function slashQuery(text: string): string | null {
  const match = /^\/([a-z0-9-]*)$/.exec(text);
  return match ? match[1] : null;
}

/** The commands the chat can run now, less any a skill's name takes (skills win). */
export function availableCommands(available: Iterable<SlashCommandId>, skillNames: readonly string[] = []): SlashCommand[] {
  const ids = new Set(available);
  const taken = new Set(skillNames);
  return SLASH_COMMANDS.filter((command) => ids.has(command.id) && !taken.has(command.name));
}

/**
 * What the list shows for `text`: the available commands whose name starts with the query, then the
 * skills that do (`skills` are the ones that can be picked now; `skillNames` every skill that is on,
 * for the clash rule). A name typed in full comes first. Empty when the box is not a bare "/name".
 */
export function slashOptions<S extends SlashSkill>(
  text: string,
  { commands, skills = [], skillNames = skills.map((skill) => skill.name) }: { commands: Iterable<SlashCommandId>; skills?: readonly S[]; skillNames?: readonly string[] },
): SlashOption<S>[] {
  const query = slashQuery(text);
  if (query === null) return [];
  const options: SlashOption<S>[] = [
    ...availableCommands(commands, skillNames).filter((command) => command.name.startsWith(query)).map((command) => ({ kind: "command" as const, command })),
    ...skills.filter((skill) => skill.name.startsWith(query)).map((skill) => ({ kind: "skill" as const, skill })),
  ];
  const exact = options.findIndex((option) => optionName(option) === query);
  if (exact > 0) options.unshift(...options.splice(exact, 1));
  return options;
}

export function optionName(option: SlashOption): string {
  return option.kind === "command" ? option.command.name : option.skill.name;
}

/** The command a whole message names ("/usage", give or take spaces), when it can run; else null. */
export function parseSlashCommand(text: string, commands: Iterable<SlashCommandId>, skillNames: readonly string[] = []): SlashCommandId | null {
  const match = /^\/([a-z0-9-]+)$/.exec(text.trim());
  if (!match) return null;
  return availableCommands(commands, skillNames).find((command) => command.name === match[1])?.id ?? null;
}
