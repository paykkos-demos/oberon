type Value = string | number | boolean | string[];
export type Answer = Record<string, Value>;

/** One question of a form. */
export interface QuestionField {
  key: string;
  type: "string" | "number" | "integer" | "boolean" | "multiselect" | "external";
  title?: string;
  description?: string;
  required?: boolean;
  hidden?: boolean;
  /** Conditions on earlier answers. */
  when?: Array<{ key: string; op: "eq" | "neq"; value: Value }>;
  options?: Array<{ value: string; label: string; description?: string }>;
  /** Whether other answers than the options are allowed. */
  custom?: boolean;
  url?: string;
}

export interface Question {
  fields: QuestionField[];
  /** The place of the field that is asked now. The number of fields when all are answered. */
  index: number;
  answer: Answer;
  /** The options that are checked in a field that allows several. */
  checked: string[];
}

function isAsked({ hidden, when = [] }: QuestionField, answer: Answer): boolean {
  return !hidden && when.every(({ key, op, value }) => (answer[key] === value) === (op === "eq"));
}

function goTo(question: Question, from: number): Question {
  const { fields, answer } = question;
  const next = fields.findIndex((field, index) => index >= from && isAsked(field, answer));
  return { ...question, index: next === -1 ? fields.length : next, checked: [] };
}

export const startQuestion = (fields: QuestionField[]): Question =>
  goTo({ fields, index: 0, answer: {}, checked: [] }, 0);

/** Answers the current field, or skips it without a value, and goes to the next one. */
export function answerField(question: Question, value?: Value): Question {
  const { key } = question.fields[question.index];
  const answer = value === undefined ? question.answer : { ...question.answer, [key]: value };
  return goTo({ ...question, answer }, question.index + 1);
}

export function toggleOption(question: Question, value: string): Question {
  const { checked } = question;
  return {
    ...question,
    checked: checked.includes(value) ? checked.filter((each) => each !== value) : [...checked, value],
  };
}

/** Whether the current field can be answered by typing. */
export function takesText({ fields, index }: Question): boolean {
  const field = fields.at(index);
  if (index >= fields.length || !field) return false;
  if (field.type === "number" || field.type === "integer") return true;
  return (field.type === "string" && !field.options?.length) || (field.custom === true && field.type !== "boolean");
}

/** The typed text as an answer to the current field, or null if it does not fit. */
export function answerFromText({ fields, index, checked }: Question, text: string): Value | null {
  const { type } = fields[index];
  if (type === "multiselect") return [...checked, text];
  if (type !== "number" && type !== "integer") return text;
  const number = Number(text);
  return Number.isNaN(number) || (type === "integer" && !Number.isInteger(number)) ? null : number;
}
