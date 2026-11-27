import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
export declare function isValidTargetId(targetId: string): boolean;
export declare function isWithinCanonicalRoot(canonicalRoot: string, candidatePath: string): boolean;
export type SafePathResult = {
    ok: true;
    absPath: string;
    canonicalRoot: string;
} | {
    ok: false;
    status: 400 | 403 | 404;
    error: string;
};
export declare function resolveSafeRepoPath(repoRoot: string, relPath: string, opts?: {
    allowRoot?: boolean;
    allowDirectory?: boolean;
}): SafePathResult;
export interface GraphApiPluginOptions {
    readOnly?: boolean;
}
export declare function createGraphApiMiddleware(repoRoot: string, options?: GraphApiPluginOptions): (req: IncomingMessage, res: ServerResponse, next: () => void) => Promise<void>;
export declare function graphApiPlugin(repoRoot: string, options?: GraphApiPluginOptions): Plugin;
