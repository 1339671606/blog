export function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
export function queryTerms(query: string): string[] {
    return [...new Set(query.trim().split(/\s+/).filter(Boolean))];
}
export function patternFor(query: string): RegExp {
    return new RegExp(queryTerms(query).map(escapeRegExp).join("|"), "gi");
}
// A command can touch Chinese text, but "cp" inside "CPU" is not a command.
export function termPattern(term: string): string {
    const source = escapeRegExp(term);
    return /^\w+$/.test(term) ? "(?<![a-zA-Z0-9_-])" + source + "(?![a-zA-Z0-9_])" : source;
}
