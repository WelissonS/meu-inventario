// New bundle entry, separate from the currently published native auth bundle.
// Default fetch remains unchanged; named RPC is only for explicitly configured private bindings.
export {default} from './isolated-entry.mjs';
export {NativeAssistantSession} from './assistant-rpc-entrypoint.mjs';
