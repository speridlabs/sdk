export class SperidError extends Error {
    public override readonly name = 'SperidError';
    public readonly code: ErrorCode;
    public readonly status: number | undefined;

    public constructor(code: ErrorCode, message: string, status?: number) {
        super(message);
        this.code = code;
        this.status = status;
    }
}

type ErrorCode = 'http' | 'timeout' | 'network' | 'protocol' | 'configuration' | 'output';

export const protocolError = () => new SperidError('protocol', 'Unexpected response from the API or file storage.');
export const timeoutError = () => new SperidError('timeout', 'The request or wait deadline expired.');

export const positiveDuration = (milliseconds: number) => {
    if (!Number.isFinite(milliseconds) || milliseconds <= 0 || milliseconds > 2_147_483_647)
        throw new SperidError('configuration', 'Expected a positive timeout or interval in milliseconds.');
    return Math.ceil(milliseconds);
};

export const checkHeader = (value: string | undefined, name: string) => {
    if (!value || !/^[\x21-\x7e]{1,255}$/.test(value))
        throw new SperidError('configuration', `Missing or invalid ${name}.`);
    return value;
};
