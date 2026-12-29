import {
    file,
    Sperid,
    type Estimate,
    type ModelKey,
    type Run,
    type RunRequest,
    type Iris360Output,
    type ModelOptions,
} from '@speridlabs/sdk';

export const verifyTypes = async (client: Sperid) => {
    const photos = [await client.upload('photo.jpg')];
    const request = {
        workflowKey: 'iris360',
        inputs: { photos },
        params: { preset: 'Pro' },
    } satisfies RunRequest;
    const { id } = await client.createRun(request);
    const run = await client.waitRun(id);
    const output: Iris360Output = 'panorama.jpg';
    await client.runModel('iris360', { inputs: { photos: [file('courtyard.jpg')] }, params: { preset: 'Pro' } });
    await client.runModel('mundus', {
        inputs: { panorama: [client.outputId(run, output)] },
        params: { preset: 'Fast' },
    });
    await client.runModel('mundus', { inputs: { prompt: 'A courtyard', photos } });
    await client.runModel('mundus', { inputs: { panorama: [client.outputId(run, output)] }, params: { preset: 'Dev' } });
    await client.runModel('mundus', {
        inputs: { panorama: [client.outputId(run, output)] },
        params: { preset: 'Pro', width: 8192 },
    });
    const [model] = await client.listModels();
    if (model) await client.runModel(model.key, { inputs: { image: [client.outputId(run, output)] } });
};

type Invalid<Bad extends false> = Bad;
type NullWidth = { width: null };
export type InvalidQuote = Invalid<NullWidth extends Estimate['params'] ? true : false>;
export type InvalidDiscoveredParams = Invalid<NullWidth extends ModelOptions<ModelKey>['params'] ? true : false>;
export const stored = { width: null } satisfies Run['params'];
export type Empty = Invalid<{ workflowKey: 'iris360'; inputs: {} } extends RunRequest ? true : false>;
export type InvalidInput = Invalid<{ inputs: { photos: string } } extends ModelOptions<'iris360'> ? true : false>;
export type InvalidPreset = Invalid<
    { inputs: { prompt: string }; params: { preset: 'fast' } } extends ModelOptions<'iris360'> ? true : false
>;
export type InvalidWorldPreset = Invalid<
    { inputs: { prompt: string }; params: { preset: 'pro' } } extends ModelOptions<'mundus'> ? true : false
>;
