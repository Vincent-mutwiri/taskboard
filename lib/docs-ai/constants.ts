/** Shared by the intake route, the extractor and the browser file pickers. */
export const MAX_INTAKE_FILES = 10;
export const MAX_INTAKE_FILE_BYTES = 25 * 1024 * 1024;

export const INTAKE_ACCEPT = [
    '.md', '.markdown', '.mdx', '.txt', '.rst',
    '.html', '.htm',
    '.docx',
    '.pdf',
    '.png', '.jpg', '.jpeg', '.webp', '.gif', '.heic',
    '.json', '.yaml', '.yml', '.toml', '.ini', '.csv', '.xml', '.sql', '.sh', '.log',
    '.js', '.ts', '.jsx', '.tsx', '.py', '.go', '.rs', '.java', '.php', '.rb', '.c', '.cpp', '.h', '.css',
].join(',');
