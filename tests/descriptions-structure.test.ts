import { INodeProperties, INodePropertyOptions } from 'n8n-workflow';
import { nodeProperties, resourceOptions } from '../nodes/FirstSpiritRestApi/descriptions';
import { operationRoutes } from '../nodes/FirstSpiritRestApi/operations';
import { placeholderNames } from '../nodes/FirstSpiritRestApi/parameters';

function operationProperty(resource: string): INodeProperties | undefined {
	return nodeProperties.find(
		(property) =>
			property.name === 'operation' &&
			(property.displayOptions?.show?.resource as string[] | undefined)?.includes(resource),
	);
}

function operationValues(resource: string): string[] {
	const options = (operationProperty(resource)?.options ?? []) as INodePropertyOptions[];
	return options.map((option) => String(option.value));
}

const resources = resourceOptions.map((option) => String(option.value));

describe('descriptions', () => {
	it('offers no file-system based upload (verified nodes must not touch the file system)', () => {
		const names = nodeProperties.map((property) => property.name);
		expect(names).not.toContain('filePath');
		expect(names).not.toContain('uploadSource');
	});

	it('exposes every resource that has routes', () => {
		const routed = [...new Set(operationRoutes.map((route) => route.resource))].sort();
		expect(resources.slice().sort()).toEqual(expect.arrayContaining(routed));
	});

	it.each(resources)('offers exactly the routed operations for %s', (resource) => {
		const routed = operationRoutes
			.filter((route) => route.resource === resource)
			.map((route) => route.operation)
			.sort();
		expect(operationValues(resource).sort()).toEqual(routed);
	});

	it.each(resources)('gives every operation of %s an action', (resource) => {
		const options = (operationProperty(resource)?.options ?? []) as INodePropertyOptions[];
		for (const option of options) {
			expect(option.action ?? '').not.toBe('');
		}
	});

	it.each(resources)('defaults to an existing operation for %s', (resource) => {
		expect(operationValues(resource)).toContain(String(operationProperty(resource)?.default));
	});

	// ── Visibility of the fields execute() will read ──────────────────────────
	//
	// Checking that a field of the right NAME exists somewhere in nodeProperties is not enough:
	// a {pageUid} placeholder on a route of any other resource would pass because the page
	// resource happens to declare pageUid. These checks evaluate the real displayOptions and
	// require exactly one VISIBLE field per parameter for that resource and operation.

	function isVisible(property: INodeProperties, resource: string, operation: string): boolean {
		const show = property.displayOptions?.show as Record<string, unknown[]> | undefined;
		const hide = property.displayOptions?.hide as Record<string, unknown[]> | undefined;
		if (show?.resource !== undefined && !show.resource.includes(resource)) return false;
		if (show?.operation !== undefined && !show.operation.includes(operation)) return false;
		// hide ORs its conditions: any matching key hides the field.
		if (hide?.resource?.includes(resource)) return false;
		if (hide?.operation?.includes(operation)) return false;
		return true;
	}

	function visibleFields(name: string, resource: string, operation: string): INodeProperties[] {
		return nodeProperties.filter(
			(property) => property.name === name && isVisible(property, resource, operation),
		);
	}

	/** Every node parameter execute() reads for this route, apart from page/size. */
	function requiredFields(route: (typeof operationRoutes)[number]): string[] {
		const names = placeholderNames(route.path).map((placeholder) =>
			// The folder wildcard '**' is exposed as the readable field 'folderPath'.
			placeholder === '**' ? 'folderPath' : placeholder,
		);
		if (route.languageSuffix) names.push('language');
		for (const name of route.query ?? []) {
			if (name === 'page' || name === 'size') continue;
			names.push(name);
		}
		return names;
	}

	const routeCases = operationRoutes.map(
		(route) => [`${route.resource}:${route.operation}`, route] as const,
	);

	it.each(routeCases)('shows exactly one field per parameter of %s', (_label, route) => {
		for (const name of requiredFields(route)) {
			const visible = visibleFields(name, route.resource, route.operation);
			expect({ field: name, visible: visible.length }).toEqual({ field: name, visible: 1 });
		}
	});

	it('covers every route with the visibility check', () => {
		expect(routeCases).toHaveLength(operationRoutes.length);
		expect(routeCases.length).toBeGreaterThan(140);
	});

	it('tells the user that the folder dropdowns are limited to 100 entries', () => {
		const folderLocators = nodeProperties.filter(
			(property) =>
				property.type === 'resourceLocator' &&
				(property.modes ?? []).some((mode) => {
					const method = (mode.typeOptions as Record<string, unknown> | undefined)
						?.searchListMethod;
					return method === 'searchFolders' || method === 'searchParentFolders';
				}),
		);
		expect(folderLocators.length).toBeGreaterThan(0);
		for (const property of folderLocators) {
			expect({ name: property.name, hint: property.hint }).toEqual({
				name: property.name,
				hint: expect.stringContaining('100'),
			});
		}
	});

	it('gives every property a default', () => {
		for (const property of nodeProperties) {
			expect(property.default).toBeDefined();
		}
	});

	it('ends no description with a period', () => {
		// n8n's house convention, enforced by ESLint's
		// node-param-description-excess-final-period on the object literals it can
		// see statically. Builder-produced fields are invisible to that rule, so the
		// whole shipped property list is checked here instead. The sole exception is
		// the canonical dynamic-options help sentence, whose wording n8n mandates
		// verbatim -- including its final period.
		const offenders = nodeProperties
			.filter((property) => typeof property.description === 'string')
			.filter((property) => !property.description!.includes('docs.n8n.io/code/expressions'))
			.filter((property) => /\.$/.test(property.description!))
			.map((property) => property.name);
		expect(offenders).toEqual([]);
	});

	it('resource dropdown in nodeProperties lists exactly the resources in resourceOptions', () => {
		const resourceProp = nodeProperties.find((p) => p.name === 'resource');
		const inlineValues = ((resourceProp?.options ?? []) as INodePropertyOptions[])
			.map((o) => String(o.value))
			.sort();
		const exportedValues = resourceOptions.map((o) => String(o.value)).sort();
		expect(inlineValues).toEqual(exportedValues);
	});

	it.each(['page', 'section'])(
		'%s link index is a required number shown only for getDomLink and updateDomLink',
		(resource) => {
			const linkIndex = nodeProperties.filter(
				(property) =>
					property.name === 'index' &&
					(property.displayOptions?.show?.resource as string[] | undefined)?.includes(resource) &&
					(property.displayOptions?.show?.operation as string[] | undefined)?.includes(
						'getDomLink',
					),
			);
			expect(linkIndex).toHaveLength(1);
			expect(linkIndex[0].type).toBe('number');
			expect(linkIndex[0].required).toBe(true);
			expect(linkIndex[0].displayOptions?.show?.operation).toEqual(['getDomLink', 'updateDomLink']);
		},
	);

	it('labels folderPath as the parent folder for create operations only', () => {
		const visibleFolderPaths = (operation: string) =>
			nodeProperties.filter((property) => {
				const show = property.displayOptions?.show;
				const operations = show?.operation as string[] | undefined;
				return (
					property.name === 'folderPath' &&
					(show?.resource as string[] | undefined)?.includes('folder') &&
					(operations === undefined || operations.includes(operation))
				);
			});

		const folderOperations = operationValues('folder');
		const createOperations = folderOperations.filter((operation) => operation.startsWith('create'));
		expect(createOperations).toHaveLength(4);

		for (const operation of folderOperations) {
			const visible = visibleFolderPaths(operation);
			expect(visible).toHaveLength(1);
			expect(visible[0].displayName).toBe(
				createOperations.includes(operation) ? 'Parent Folder Name or ID' : 'Folder Name or ID',
			);
		}
	});

	describe('example request bodies', () => {
		function bodyFor(resource: string, operation: string): Record<string, unknown> | undefined {
			const property = nodeProperties.find(
				(p) =>
					p.name === 'body' &&
					(p.displayOptions?.show?.resource as string[] | undefined)?.includes(resource) &&
					(p.displayOptions?.show?.operation as string[] | undefined)?.includes(operation),
			);
			return property ? JSON.parse(String(property.default)) : undefined;
		}

		const jsonBodies: Array<[string, string]> = [
			...['pageTemplate', 'sectionTemplate', 'linkTemplate'].flatMap((resource) =>
				['setDomEditor', 'validateDomEditor'].map((op): [string, string] => [resource, op]),
			),
			['page', 'updateDomLink'],
			['section', 'updateDomLink'],
			['formatTemplate', 'updateSettings'],
			['script', 'execute'],
		];

		it.each(jsonBodies)('pre-fills the body of %s.%s with a non-empty example', (resource, op) => {
			const body = bodyFor(resource, op);
			expect(body).toBeDefined();
			expect(Object.keys(body as object).length).toBeGreaterThan(0);
		});

		it('covers every JSON body field of the node', () => {
			const bodies = nodeProperties.filter((p) => p.name === 'body' && p.type === 'json');
			for (const property of bodies) {
				expect(JSON.parse(String(property.default))).not.toEqual({});
			}
		});

		it.each(['pageTemplate', 'sectionTemplate', 'linkTemplate'])(
			'validates %s DOM content with name, type and content',
			(resource) => {
				expect(bodyFor(resource, 'validateDomEditor')).toEqual({
					name: '<editor name>',
					type: 'CMS_INPUT_DOM',
					content: '<p>Test <b>bold</b></p>',
				});
			},
		);

		it.each(['pageTemplate', 'sectionTemplate', 'linkTemplate'])(
			'sets %s DOM editor with placeholder UIDs, not empty lists',
			(resource) => {
				expect(bodyFor(resource, 'setDomEditor')).toEqual({
					name: '<editor name>',
					type: 'CMS_INPUT_DOM',
					configuration: {
						formats: ['<format template UID>'],
						linkEditors: ['<link template UID>'],
					},
				});
			},
		);

		it.each(['page', 'section'])('updates a %s inline link with text and form', (resource) => {
			expect(bodyFor(resource, 'updateDomLink')).toEqual({
				language: 'EN',
				text: 'Link text',
				template: '<link template UID>',
				form: {
					editors: [{ name: '<editor name>', type: 'CMS_INPUT_TEXT', content: '<value>' }],
				},
			});
		});

		it('updates format template settings', () => {
			expect(bodyFor('formatTemplate', 'updateSettings')).toEqual({
				tooltip: '<tooltip text>',
				display: 'INLINE',
				bold: true,
			});
		});

		it('executes a script with a context map', () => {
			expect(bodyFor('script', 'execute')).toEqual({ '<variable name>': '<value>' });
		});
	});

	describe('create folder inputs', () => {
		const createOperations = [
			'createMediumFolder',
			'createPageFolder',
			'createPageReferenceFolder',
			'createTemplateFolder',
		];
		const visibleFor = (name: string, operation: string) =>
			nodeProperties.filter((property) => {
				const show = property.displayOptions?.show;
				const operations = show?.operation as string[] | undefined;
				return (
					property.name === name &&
					(show?.resource as string[] | undefined)?.includes('folder') &&
					(operations === undefined || operations.includes(operation))
				);
			});

		it.each(createOperations)(
			'%s offers display names as a list with a language dropdown',
			(op) => {
				const [displayNames, ...rest] = visibleFor('displayNames', op);
				expect(rest).toHaveLength(0);
				expect(displayNames.type).toBe('fixedCollection');
				expect(displayNames.typeOptions?.multipleValues).toBe(true);

				const group = (displayNames.options ?? [])[0] as { values?: INodeProperties[] };
				const fields = group.values ?? [];
				const language = fields.find((field) => field.name === 'language');
				expect(language?.type).toBe('resourceLocator');
				expect(JSON.stringify(language?.modes)).toContain('searchLanguages');
				expect(fields.find((field) => field.name === 'name')?.type).toBe('string');
			},
		);

		it('offers languages for createPageReferenceFolder only', () => {
			for (const op of createOperations) {
				expect(visibleFor('languages', op)).toHaveLength(
					op === 'createPageReferenceFolder' ? 1 : 0,
				);
			}
		});
	});
});
