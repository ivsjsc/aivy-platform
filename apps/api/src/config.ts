// The hosted Edge Runtime does not permit modifying environment variables.
// Runtime overrides are initialized once before constructing the API.
let overrides: Readonly<Record<string,string>> = Object.freeze({});
export function configureRuntime(values: Record<string,string>) { overrides = Object.freeze({...values}); }
export function env(name:string):string|undefined { return overrides[name] ?? process.env[name]; }
