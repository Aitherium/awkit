/**
 * Public build of awkit: this module is a typed fail-closed stub matching
 * `src/webml/index.ts`. The in-browser WASP GGUF streaming runtime is part of
 * the Aitherium platform and is not published in the public mirror.
 *
 * `@aitherium/awasp` re-exports this entry point so downstream TypeScript
 * consumers can resolve its contract cleanly without vendoring streaming
 * constants into a second tree.
 */

export const WASP_AVAILABLE = false as const;

export class WaspUnavailableError extends Error {
  constructor(
    operation: string,
    message = `awasp/${operation}: the in-browser WASP streaming runtime is not bundled in the public @aitherium/awkit build`,
  ) {
    super(message);
    this.name = 'WaspUnavailableError';
  }
}

export interface WaspManifestChunk {
  index: number;
  offset: number;
  length: number;
  sha256: string;
}

export interface WaspManifest {
  version: number;
  file: string;
  totalBytes: number;
  chunkBytes: number;
  largestTensorGpuBytes: number;
  chunks: WaspManifestChunk[];
}

export interface WaspDeviceBudget {
  maxBufferSize: number;
  maxStorageBufferBindingSize: number;
  maxTensorBytes: number;
}

export interface WaspSourceOptions {
  urls: string[];
  signal?: AbortSignal;
  fetchImpl?: typeof fetch;
}

export interface WaspSource {
  readonly urls: readonly string[];
  fetchRange(start: number, endExclusive: number, signal?: AbortSignal): Promise<Uint8Array>;
  close(): Promise<void>;
}

export interface WaspTensorDescriptor {
  name: string;
  offset: number;
  byteLength: number;
}

export interface WaspUploadOptions {
  budget?: WaspDeviceBudget;
  signal?: AbortSignal;
  onProgress?: (loadedBytes: number, totalBytes: number) => void;
}

export function deviceBudget(_adapter?: unknown): WaspDeviceBudget {
  throw new WaspUnavailableError('deviceBudget');
}

export async function fetchWaspManifest(
  _weightsUrl: string,
  _opts?: { signal?: AbortSignal; fetchImpl?: typeof fetch },
): Promise<WaspManifest | null> {
  throw new WaspUnavailableError('fetchWaspManifest');
}

export async function openWaspSource(_opts: WaspSourceOptions): Promise<WaspSource> {
  throw new WaspUnavailableError('openWaspSource');
}

export async function uploadStreaming(
  _device: unknown,
  _fetchRange: WaspSource['fetchRange'],
  _tensor: WaspTensorDescriptor,
  _opts?: WaspUploadOptions,
): Promise<unknown> {
  throw new WaspUnavailableError('uploadStreaming');
}
