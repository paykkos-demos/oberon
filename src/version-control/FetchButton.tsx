import { IconButton } from "../shared/IconButton";
import { useModalStop } from "../shared/modal-focus";

export function FetchButton({ onFetch }: { onFetch: () => void }) {
  const { ref, focused } = useModalStop("fetch", { press: onFetch });
  return (
    <box ref={ref} flexShrink={0}>
      <IconButton picture="fetch" label="Fetch from the remotes" hasTooltipToLeft active={false} focused={focused} onPress={onFetch} />
    </box>
  );
}
