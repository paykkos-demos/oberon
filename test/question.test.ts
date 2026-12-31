import { describe, expect, it } from "bun:test";
import { answerField, answerFromText, startQuestion, takesText, toggleOption, type QuestionField } from "../src/agent/question";

const field = (key: string, rest: Partial<QuestionField> = {}): QuestionField => ({ key, type: "string", ...rest });

describe("questions of the agent", () => {
  it("leaves out hidden fields and those whose condition is not met", () => {
    const when = (value: string, op: "eq" | "neq" = "eq") => [{ key: "a", op, value }];
    const fields = [
      field("secret", { hidden: true }),
      field("a"),
      field("only-x", { when: when("x") }),
      field("not-x", { when: when("x", "neq") }),
    ];
    const start = startQuestion(fields);
    expect(start.index).toBe(1);
    expect(answerField(start, "x").index).toBe(2);
    expect(answerField(start, "y").index).toBe(3);
    expect(answerField(answerField(start, "x"), "z")).toMatchObject({ index: 4, answer: { a: "x", "only-x": "z" } });
    expect(answerField(start).answer).toEqual({});
  });

  it("knows which fields can be typed", () => {
    const options = [{ value: "o", label: "O" }];
    const typed = (rest: Partial<QuestionField>) => takesText(startQuestion([field("a", rest)]));
    expect([typed({}), typed({ options }), typed({ options, custom: true })]).toEqual([true, false, true]);
    expect([typed({ type: "number" }), typed({ type: "boolean" }), typed({ type: "multiselect", options })]).toEqual([true, false, false]);
    expect(takesText(startQuestion([]))).toBe(false);
  });

  it("turns typed text into the right kind of answer", () => {
    const from = (type: QuestionField["type"], text: string) => answerFromText(startQuestion([field("a", { type })]), text);
    expect([from("string", "4"), from("number", "4.5"), from("integer", "4.5"), from("number", "x")]).toEqual(["4", 4.5, null, null]);
    const sizes = toggleOption(toggleOption(startQuestion([field("a", { type: "multiselect" })]), "s"), "l");
    expect(answerFromText(sizes, "xl")).toEqual(["s", "l", "xl"]);
    expect(toggleOption(sizes, "s").checked).toEqual(["l"]);
  });
});
