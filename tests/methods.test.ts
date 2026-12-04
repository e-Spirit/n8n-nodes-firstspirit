import { INodeProperties } from 'n8n-workflow';
import { listSearch } from '../nodes/FirstSpiritRestApi/methods/listSearch';
import { loadOptions } from '../nodes/FirstSpiritRestApi/methods/loadOptions';
import { methods } from '../nodes/FirstSpiritRestApi/methods';
import { operationRoutes } from '../nodes/FirstSpiritRestApi/operations';
import { nodeProperties } from '../nodes/FirstSpiritRestApi/descriptions';

function contextReturning(response: unknown, projectId: unknown = '1') {
	const httpRequest = jest.fn().mockResolvedValue(response);
	return {
		httpRequest,
		context: {
			getCredentials: jest.fn().mockResolvedValue({
				username: 'u',
				password: 'p',
				baseUrl: 'https://host/rest',
			}),
			getNode: jest.fn().mockReturnValue({ name: 'FirstSpirit REST API' }),
			getNodeParameter: jest.fn().mockReturnValue(projectId),
			getCurrentNodeParameter: jest.fn().mockReturnValue(projectId),
			helpers: {
				httpRequestWithAuthentication: (_credential: string, options: unknown) =>
					httpRequest(options),
			},
		},
	};
}

describe('listSearch.searchProjects', () => {
	it('maps projects to name and value', async () => {
		const { context } = contextReturning([
			{ id: 1, name: 'Corporate Site' },
			{ id: 2, name: 'Campaign' },
		]);

		const result = await listSearch.searchProjects.call(context as never);

		expect(result.results).toEqual([
			{ name: 'Corporate Site', value: '1' },
			{ name: 'Campaign', value: '2' },
		]);
	});

	it('filters case insensitively', async () => {
		const { context } = contextReturning([
			{ id: 1, name: 'Corporate Site' },
			{ id: 2, name: 'Campaign' },
		]);

		const result = await listSearch.searchProjects.call(context as never, 'camp');

		expect(result.results).toEqual([{ name: 'Campaign', value: '2' }]);
	});

	it('returns an empty result list for an empty response', async () => {
		const { context } = contextReturning([]);

		const result = await listSearch.searchProjects.call(context as never);

		expect(result.results).toEqual([]);
	});

	it('falls back to the uid when an entry has no name', async () => {
		const { context } = contextReturning([{ id: 7, uid: 'internal_project' }]);

		const result = await listSearch.searchProjects.call(context as never);

		expect(result.results).toEqual([{ name: 'internal_project', value: '7' }]);
	});
});

describe('listSearch.searchPages', () => {
	it('uses the uid as the value', async () => {
		const { context } = contextReturning([{ uid: 'homepage', displayName: 'Homepage' }]);

		const result = await listSearch.searchPages.call(context as never);

		expect(result.results).toEqual([{ name: 'Homepage', value: 'homepage' }]);
	});
});

describe('listSearch template DOM editors', () => {
	const cases = [
		['searchPageTemplateEditors', '/templates/page-templates/home/gom/form'],
		['searchSectionTemplateEditors', '/templates/section-templates/home/gom/form'],
		['searchLinkTemplateEditors', '/templates/link-templates/home/gom/form'],
	] as const;

	it.each(cases)('%s lists the editors of the selected template', async (method, path) => {
		const { context, httpRequest } = contextReturning({
			editors: [
				{ name: 'st_text', type: 'CMS_INPUT_DOM' },
				{ name: 'st_title', type: 'CMS_INPUT_TEXT' },
			],
		});
		context.getCurrentNodeParameter.mockImplementation((name: string) =>
			name === 'templateUid' ? 'home' : '1',
		);

		const result = await listSearch[method].call(context as never);

		expect(httpRequest.mock.calls[0][0].url).toContain(path);
		expect(result.results).toEqual([
			{ name: 'st_text (CMS_INPUT_DOM)', value: 'st_text' },
			{ name: 'st_title (CMS_INPUT_TEXT)', value: 'st_title' },
		]);
	});

	it.each(cases)('%s returns nothing while no template is selected', async (method) => {
		const { context, httpRequest } = contextReturning({ editors: [] });
		context.getCurrentNodeParameter.mockImplementation((name: string) =>
			name === 'templateUid' ? '' : '1',
		);

		const result = await listSearch[method].call(context as never);

		expect(result.results).toEqual([]);
		expect(httpRequest).not.toHaveBeenCalled();
	});
});

// ── Folder search (breadth-first walk from the store root) ────────────────────

describe('listSearch folder search', () => {
	/** Serves one FolderContentDTO per request path; unknown paths answer 404. */
	function folderTree(tree: Record<string, Array<{ name: string; type: string }>>) {
		const requested: string[] = [];
		const httpRequest = jest.fn(async (options: { url: string }) => {
			const marker = '-folders/';
			const at = options.url.indexOf(marker);
			const path = decodeURIComponent(options.url.slice(at + marker.length));
			requested.push(path);
			if (!(path in tree)) throw new Error('404');
			return { uid: path, children: tree[path] };
		});
		return { httpRequest, requested };
	}

	function contextFor(
		httpRequest: jest.Mock,
		current: Record<string, string>,
	): Record<string, unknown> {
		return {
			getCredentials: jest.fn().mockResolvedValue({
				username: 'u',
				password: 'p',
				baseUrl: 'https://host/rest',
			}),
			getNode: jest.fn().mockReturnValue({ name: 'FirstSpirit REST API' }),
			getCurrentNodeParameter: jest.fn((name: string) => current[name] ?? ''),
			helpers: {
				httpRequestWithAuthentication: (_credential: string, options: unknown) =>
					httpRequest(options as { url: string }),
			},
		};
	}

	const tree = {
		root: [
			{ name: 'marketing', type: 'pagefolder' },
			{ name: 'home', type: 'page' },
			{ name: 'shop', type: 'pagefolder' },
		],
		'root/marketing': [{ name: 'news', type: 'pagefolder' }],
		'root/marketing/news': [],
		'root/shop': [{ name: 'banner', type: 'page' }],
	};

	it('lists the root and every sub-folder, leaving out leaves', async () => {
		const { httpRequest } = folderTree(tree);
		const context = contextFor(httpRequest, { projectId: '1', operation: 'getPageFolder' });

		const result = await listSearch.searchFolders.call(context as never);

		expect(result.results.map((r) => r.value)).toEqual([
			'/',
			'/marketing',
			'/shop',
			'/marketing/news',
		]);
	});

	it('returns the parent folders in the format of the request body', async () => {
		const { httpRequest } = folderTree(tree);
		const context = contextFor(httpRequest, {
			projectId: '1',
			resource: 'page',
			operation: 'move',
		});

		const result = await listSearch.searchParentFolders.call(context as never);

		expect(result.results.map((r) => r.value)).toEqual([
			'/',
			'/marketing',
			'/shop',
			'/marketing/news',
		]);
	});

	it('offers the same path format for folderPath and parent', async () => {
		const { httpRequest } = folderTree(tree);
		const current = { projectId: '1', resource: 'page', operation: 'move' };

		const folders = await listSearch.searchFolders.call(contextFor(httpRequest, current) as never);
		const parents = await listSearch.searchParentFolders.call(
			contextFor(httpRequest, current) as never,
		);

		expect(folders.results).toEqual(parents.results);
	});

	it('still walks the store from its root', async () => {
		const { httpRequest, requested } = folderTree(tree);
		const context = contextFor(httpRequest, { projectId: '1', operation: 'getPageFolder' });

		await listSearch.searchFolders.call(context as never);

		expect(requested[0]).toBe('root');
	});

	it('filters case insensitively', async () => {
		const { httpRequest } = folderTree(tree);
		const context = contextFor(httpRequest, { projectId: '1', operation: 'getPageFolder' });

		const result = await listSearch.searchFolders.call(context as never, 'NEWS');

		expect(result.results.map((r) => r.value)).toEqual(['/marketing/news']);
	});

	it('stops after 100 folders instead of walking the whole store', async () => {
		const wide = {
			root: Array.from({ length: 150 }, (_, i) => ({ name: `f${i}`, type: 'pagefolder' })),
		} as Record<string, Array<{ name: string; type: string }>>;
		const { httpRequest } = folderTree(wide);
		const context = contextFor(httpRequest, { projectId: '1', operation: 'getPageFolder' });

		const result = await listSearch.searchFolders.call(context as never);

		expect(result.results).toHaveLength(100);
	});

	it('keeps a folder whose request fails and continues with the remaining folders', async () => {
		// 'root/shop' is missing from the tree, so its request fails (404) like a 403 would.
		const { httpRequest, requested } = folderTree({
			root: tree.root,
			'root/marketing': tree['root/marketing'],
			'root/marketing/news': [],
		});
		const context = contextFor(httpRequest, { projectId: '1', operation: 'getPageFolder' });

		const result = await listSearch.searchFolders.call(context as never);

		expect(result.results.map((r) => r.value)).toEqual([
			'/',
			'/marketing',
			'/shop',
			'/marketing/news',
		]);
		expect(requested).toContain('root/marketing/news');
	});

	it('returns an empty list when the request for the root fails', async () => {
		const { httpRequest } = folderTree({});
		const context = contextFor(httpRequest, { projectId: '1', operation: 'getPageFolder' });

		const result = await listSearch.searchFolders.call(context as never);

		expect(result.results).toEqual([]);
	});

	it.each([
		['getMediumFolder', 'medium-folders'],
		['updatePageFolder', 'page-folders'],
		['deletePageReferenceFolder', 'page-reference-folders'],
	])('picks the store from the operation %s', async (operation, segment) => {
		const { httpRequest } = folderTree({ root: [] });
		const context = contextFor(httpRequest, { projectId: '1', operation });

		await listSearch.searchFolders.call(context as never);

		expect(httpRequest.mock.calls[0][0].url).toContain(`/${segment}/root`);
	});

	it('uses the selected template store for template folders', async () => {
		const { httpRequest } = folderTree({ root: [] });
		const context = contextFor(httpRequest, {
			projectId: '1',
			operation: 'getTemplateFolder',
			container: 'schemas',
		});

		await listSearch.searchFolders.call(context as never);

		expect(httpRequest.mock.calls[0][0].url).toContain('/template-folders/schemas/root');
	});

	it('resolves a folder store for every folder operation', async () => {
		// folderStore derives the store from the operation name; an operation whose name
		// matches none of the store keywords would silently show an empty folder list.
		const folderOperations = operationRoutes
			.filter((route) => route.resource === 'folder')
			.map((route) => route.operation);
		expect(folderOperations.length).toBeGreaterThan(0);

		for (const operation of folderOperations) {
			const segment = operation.includes('PageReference')
				? 'page-reference-folders'
				: operation.includes('Page')
					? 'page-folders'
					: operation.includes('Medium')
						? 'medium-folders'
						: 'template-folders';
			const { httpRequest } = folderTree({ root: [] });
			const context = contextFor(httpRequest, {
				projectId: '1',
				resource: 'folder',
				operation,
				container: 'schemas',
			});

			await listSearch.searchFolders.call(context as never);

			expect({ operation, calls: httpRequest.mock.calls.length }).toEqual({ operation, calls: 1 });
			expect(httpRequest.mock.calls[0][0].url).toContain(`/${segment}/`);
		}
	});

	it.each([
		['script', 'scripts'],
		['schema', 'schemas'],
		['formatTemplate', 'format-templates'],
		['linkTemplate', 'link-templates'],
		['pageTemplate', 'page-templates'],
		['sectionTemplate', 'section-templates'],
	])('uses the %s store as parent folder list of move', async (resource, container) => {
		const { httpRequest } = folderTree({ root: [] });
		const context = contextFor(httpRequest, { projectId: '1', resource, operation: 'move' });

		await listSearch.searchParentFolders.call(context as never);

		expect(httpRequest.mock.calls[0][0].url).toContain(`/template-folders/${container}/root`);
	});

	it.each([
		['media', 'medium-folders'],
		['page', 'page-folders'],
		['pageReference', 'page-reference-folders'],
	])('uses the %s folders as parent folder list of move', async (resource, segment) => {
		const { httpRequest } = folderTree({ root: [] });
		const context = contextFor(httpRequest, { projectId: '1', resource, operation: 'move' });

		await listSearch.searchParentFolders.call(context as never);

		expect(httpRequest.mock.calls[0][0].url).toContain(`/${segment}/root`);
	});

	it('returns an empty list without a project', async () => {
		const { httpRequest } = folderTree(tree);
		const context = contextFor(httpRequest, { operation: 'getPageFolder' });

		const result = await listSearch.searchFolders.call(context as never);

		expect(result.results).toEqual([]);
		expect(httpRequest).not.toHaveBeenCalled();
	});

	it('returns an empty list when the server fails', async () => {
		const { httpRequest } = folderTree({});
		const context = contextFor(httpRequest, { projectId: '1', operation: 'getPageFolder' });

		const result = await listSearch.searchFolders.call(context as never);

		expect(result.results).toEqual([]);
	});
});

describe('loadOptions.getLanguages', () => {
	it('maps languages to options', async () => {
		const { context } = contextReturning([
			{ abbreviation: 'DE', name: 'Deutsch' },
			{ abbreviation: 'EN', name: 'English' },
		]);

		const result = await loadOptions.getLanguages.call(context as never);

		expect(result).toEqual([
			{ name: 'Deutsch', value: 'DE' },
			{ name: 'English', value: 'EN' },
		]);
	});

	it('returns an empty list when no project is selected yet', async () => {
		const { context } = contextReturning([], '');

		const result = await loadOptions.getLanguages.call(context as never);

		expect(result).toEqual([]);
	});
});

describe('loadOptions.getTemplateSets', () => {
	it('uses the uid as the value, because TemplateSetDTO carries no abbreviation', () => {
		// The OpenAPI schema for TemplateSetDTO is { uid, extension, conversionTable,
		// active, templateInspectionEnabled }. Reading an "abbreviation" off it yields
		// undefined, every option is filtered out for an empty value, and the dropdown
		// stays permanently empty -- which lint, tsc and the coverage gate all pass.
		return (async () => {
			const { context } = contextReturning([{ uid: 'html', extension: 'html' }]);

			const result = await loadOptions.getTemplateSets.call(context as never);

			expect(result).toEqual([{ name: 'html', value: 'html' }]);
		})();
	});
});

describe('loadOptions.getResolutions', () => {
	it('uses the uid as the value', async () => {
		const { context } = contextReturning([{ uid: 'ORIGINAL', width: 0, height: 0 }]);

		const result = await loadOptions.getResolutions.call(context as never);

		expect(result).toEqual([{ name: 'ORIGINAL', value: 'ORIGINAL' }]);
	});
});

// Guard: every method name referenced in nodeProperties must exist on methods

function collectSearchListMethods(properties: INodeProperties[]): string[] {
	const names: string[] = [];
	for (const prop of properties) {
		if (prop.type === 'resourceLocator' && Array.isArray(prop.modes)) {
			for (const mode of prop.modes) {
				if (
					mode.type === 'list' &&
					typeof mode.typeOptions === 'object' &&
					mode.typeOptions !== null
				) {
					const method = (mode.typeOptions as Record<string, unknown>).searchListMethod;
					if (typeof method === 'string') names.push(method);
				}
			}
		}
	}
	return [...new Set(names)];
}

function collectLoadOptionsMethods(properties: INodeProperties[]): string[] {
	const names: string[] = [];
	for (const prop of properties) {
		const typeOptions = prop.typeOptions as Record<string, unknown> | undefined;
		if (typeOptions?.loadOptionsMethod !== undefined) {
			names.push(String(typeOptions.loadOptionsMethod));
		}
	}
	return [...new Set(names)];
}

describe('methods guard', () => {
	it('every searchListMethod referenced in nodeProperties exists on methods.listSearch', () => {
		const referenced = collectSearchListMethods(nodeProperties);
		const missing = referenced.filter(
			(name) => !(name in (methods.listSearch as Record<string, unknown>)),
		);
		expect(missing).toEqual([]);
	});

	it('every loadOptionsMethod referenced in nodeProperties exists on methods.loadOptions', () => {
		const referenced = collectLoadOptionsMethods(nodeProperties);
		const missing = referenced.filter(
			(name) => !(name in (methods.loadOptions as Record<string, unknown>)),
		);
		expect(missing).toEqual([]);
	});
});
