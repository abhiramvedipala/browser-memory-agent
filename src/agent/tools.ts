import type { ToolDef } from '../llm/types.ts';

const element = { type: 'integer', description: 'Element number from the latest snapshot' };
const tool = (name: string, description: string, props: Record<string, unknown> = {}): ToolDef => ({
  name,
  description,
  input_schema: { type: 'object', properties: props, required: Object.keys(props) },
});

export const AGENT_TOOLS: ToolDef[] = [
  tool('snapshot', 'Read the current page: its text and numbered interactive elements.'),
  tool('click', 'Click an element (also ticks or unticks a checkbox).', { element }),
  tool('fill', 'Replace the text of an input or textarea.', { element, value: { type: 'string' } }),
  tool('select', 'Choose an option of a select, by its visible label or value.', { element, value: { type: 'string' } }),
  tool('press', 'Press a key, such as Enter, on an element.', { element, key: { type: 'string' } }),
];

export const AGENT_SYSTEM =
  'You complete one task on a local demo web app using the tools. Every action returns a new snapshot, and element numbers change with each one. ' +
  'Use only the task details given; never invent logins or payment data. When the task is done, reply in plain text without calling a tool.';
