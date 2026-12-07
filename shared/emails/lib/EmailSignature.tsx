import { capitalize } from "@avandar/utils";
import { EmailParagraph } from "$/emails/lib/EmailParagraph.tsx";

type Props = {
  signOff?: "warmly";
  name: string;
  title?: string;
  appName: string;
};

/** Renders email signature. */
export function EmailSignature({
  signOff = "warmly",
  name,
  title,
  appName,
}: Props): JSX.Element {
  return (
    <EmailParagraph>
      {capitalize(signOff)},
      <br />
      {name}
      {title ? (
        <>
          <br />
          {title}
        </>
      ) : null}
      <br />
      {appName}
    </EmailParagraph>
  );
}
