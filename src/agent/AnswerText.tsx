import { useEffect, useMemo, useState } from "react";
import { coloredText, loadHighlighter } from "../highlighting/colored-text";

interface AnswerTextProps {
  text: string;
  language: string;
}

/** Text in the colors of the code editor. */
export function AnswerText({ text, language }: AnswerTextProps) {
  const [isLoaded, setLoaded] = useState(false);

  useEffect(() => {
    let isMounted = true;
    void loadHighlighter().then(() => {
      if (isMounted) setLoaded(true);
    });
    return () => {
      isMounted = false;
    };
  }, []);

  // `isLoaded` only says that the colors changed.
  const content = useMemo(() => ({ isLoaded, styled: coloredText(text, language) }), [text, language, isLoaded]);
  return <text content={content.styled} wrapMode="word" flexShrink={0} />;
}
