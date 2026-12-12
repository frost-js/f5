/* eslint no-empty-pattern: ["error", { "allowObjectPatternsAsParameters": true }] -- Playwright requires destructured fixture parameters. */
import { Session } from 'node:inspector/promises';
import process from 'node:process';
import { test as base, expect } from '@playwright/test';
import { addCoverageReport } from 'monocart-reporter';
import { createCanvasNode } from './canvas.js';
import { createHitTestContext, createPath2DStub } from './path.js';
import { createAnimationWindow, stubGlobal } from './runtime.js';

export { expect };

const sourceRoot = new URL('../../src/', import.meta.url).href;

export const test = base.extend({
    unitCoverage: [async ({}, use, workerInfo) => {
        if (process.env.F5_COVERAGE !== 'true') {
            await use();
            return;
        }

        const session = new Session();
        session.connect();

        try {
            await session.post('Debugger.enable');
            await session.post('Profiler.enable');
            await session.post('Profiler.startPreciseCoverage', { callCount: true, detailed: true });
            await use();

            const { result } = await session.post('Profiler.takePreciseCoverage');
            const coverage = result.filter((entry) => entry.url.startsWith(sourceRoot));

            for (const entry of coverage) {
                const { scriptSource } = await session.post('Debugger.getScriptSource', { scriptId: entry.scriptId });
                entry.source = scriptSource;
            }

            await addCoverageReport(coverage, workerInfo);
        } finally {
            session.disconnect();
        }
    }, {
        auto: true,
        scope: 'worker',
    }],
    animationWindow: async ({}, use) => {
        await use(createAnimationWindow());
    },
    canvasNode: async ({}, use) => {
        await use((context, extra) => createCanvasNode(context, extra));
    },
    hitTestContext: async ({}, use) => {
        await use((result) => createHitTestContext(result));
    },
    path2D: [async ({}, use) => {
        const Path2DStub = createPath2DStub();
        const restorePath2D = stubGlobal('Path2D', Path2DStub);

        try {
            await use(Path2DStub);
        } finally {
            restorePath2D();
        }
    }, {
        auto: true,
    }],
});
