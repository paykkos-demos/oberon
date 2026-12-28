/**
 * React's testing API reads `IS_REACT_ACT_ENVIRONMENT` off the global scope to
 * decide whether state updates must be wrapped in `act(...)`. The `@types/react`
 * package does not declare it on the global scope, so we declare it here.
 */
declare global {
  // eslint-disable-next-line no-var
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}

export {};