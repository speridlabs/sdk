// Customer contract SHA-256: d6201129d58d9f63e08011d42d49f8607b902a11a3b48ef1bcbfcd5cd13dbba5
export const baseUrl = 'https://api.speridlabs.com';

export const operations = {
    listMorfis: ['GET', '/morfis/'],
    createMorfi: ['POST', '/morfis/'],
    getMorfi: ['GET', '/morfis/{id}'],
    deleteMorfi: ['DELETE', '/morfis/{id}'],
    cancelExecution: ['POST', '/morfis/{id}/cancel'],
    setVisibility: ['PATCH', '/morfis/{id}/visibility'],
    accessResource: ['GET', '/resources/access/{id}'],
    confirmUpload: ['POST', '/resources/confirm'],
    initMultipartUpload: ['POST', '/resources/multipart'],
    abortMultipartUpload: ['POST', '/resources/multipart/{resourceId}/abort'],
    completeMultipartUpload: ['POST', '/resources/multipart/{resourceId}/complete'],
    getMultipartPartUrls: ['POST', '/resources/multipart/{resourceId}/parts'],
    requestPresignedUpload: ['POST', '/resources/presign'],
    deleteResource: ['DELETE', '/resources/{resourceId}'],
    listWorkflows: ['GET', '/workflows/'],
    computeCost: ['POST', '/workflows/cost'],
} as const;

export const uploadContentTypes: Readonly<Record<string, string>> = {
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo',
    '.mkv': 'video/x-matroska',
    '.3gp': 'video/3gpp',
    '.3g2': 'video/3gpp2',
    '.ogv': 'video/ogg',
    '.mpg': 'video/mpeg',
    '.mpeg': 'video/mpeg',
    '.zip': 'application/zip',
};

export type Iris360Inputs1 = {
    readonly photos: readonly string[];
    readonly panorama?: readonly string[];
    readonly prompt?: string;
};

export type Iris360Inputs2 = {
    readonly photos?: readonly string[];
    readonly panorama: readonly string[];
    readonly prompt?: string;
};

export type Iris360Inputs3 = {
    readonly photos?: readonly string[];
    readonly panorama?: readonly string[];
    readonly prompt: string;
};

export type Iris360Inputs = Iris360Inputs1 | Iris360Inputs2 | Iris360Inputs3;

export type Iris360Params = {
    readonly preset?: 'Pro' | 'Dev' | 'Fast';
    readonly model?: 'pro' | 'dev' | 'fast';
    readonly width?: 2048 | 3200 | 4096 | 8192;
    readonly enhance?: boolean;
    readonly seed?: number;
};

export type Iris360Output = 'panorama.jpg' | 'preview.jpg';

export type Iris360Outputs = {
    readonly 'panorama.jpg': string;
    readonly 'preview.jpg': string;
};

export type Iris360Request = {
    readonly workflowKey: 'iris360';
    readonly inputs: Iris360Inputs;
    readonly params?: Iris360Params;
    readonly title?: string;
    readonly externalId?: string;
};

export type MundusInputs1 = {
    readonly photos: readonly string[];
    readonly panorama?: readonly string[];
    readonly prompt?: string;
};

export type MundusInputs2 = {
    readonly photos?: readonly string[];
    readonly panorama: readonly string[];
    readonly prompt?: string;
};

export type MundusInputs3 = {
    readonly photos?: readonly string[];
    readonly panorama?: readonly string[];
    readonly prompt: string;
};

export type MundusInputs = MundusInputs1 | MundusInputs2 | MundusInputs3;

export type MundusParams = {
    readonly preset?: 'Fast' | 'Dev' | 'Pro';
    readonly model?: 'fast' | 'dev' | 'pro';
    readonly width?: 4096 | 8192;
};

export type MundusOutput = 'model.sog' | 'model.ply' | 'panorama.jpg' | 'preview.jpg' | 'depth_preview.png';

export type MundusOutputs = {
    readonly 'model.sog': string;
    readonly 'model.ply': string;
    readonly 'panorama.jpg': string;
    readonly 'preview.jpg': string;
    readonly 'depth_preview.png': string;
};

export type MundusRequest = {
    readonly workflowKey: 'mundus';
    readonly inputs: MundusInputs;
    readonly params?: MundusParams;
    readonly title?: string;
    readonly externalId?: string;
};

export type RunRequest = Iris360Request | MundusRequest;

export type PublicModelKey = 'iris360' | 'mundus';
