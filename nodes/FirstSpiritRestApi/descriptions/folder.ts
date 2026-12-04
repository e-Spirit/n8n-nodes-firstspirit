import { INodeProperties } from 'n8n-workflow';
import { folderLocatorField, parentFolderField } from './shared';

const show = { resource: ['folder'] };

const updateOperations = [
	'updateMediumFolder',
	'updatePageFolder',
	'updatePageReferenceFolder',
	'updateTemplateFolder',
];

const createOperations = [
	'createMediumFolder',
	'createPageFolder',
	'createPageReferenceFolder',
	'createTemplateFolder',
];

const deleteOperations = [
	'deleteMediumFolder',
	'deletePageFolder',
	'deletePageReferenceFolder',
	'deleteTemplateFolder',
];

const getOperations = [
	'getMediumFolder',
	'getPageFolder',
	'getPageReferenceFolder',
	'getTemplateFolder',
];

/** Operations that address an existing folder, as opposed to the parent of a new one. */
const otherOperations = [...getOperations, ...updateOperations, ...deleteOperations];

const templateFolderOperations = [
	'createTemplateFolder',
	'deleteTemplateFolder',
	'getTemplateFolder',
	'updateTemplateFolder',
];

export const folderDescription: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show },
		default: 'getPageFolder',
		options: [
			{
				name: 'Create Medium Folder',
				value: 'createMediumFolder',
				action: 'Create a medium folder',
			},
			{ name: 'Create Page Folder', value: 'createPageFolder', action: 'Create a page folder' },
			{
				name: 'Create Page Reference Folder',
				value: 'createPageReferenceFolder',
				action: 'Create a page reference folder',
			},
			{
				name: 'Create Template Folder',
				value: 'createTemplateFolder',
				action: 'Create a template folder',
			},
			{
				name: 'Delete Medium Folder',
				value: 'deleteMediumFolder',
				action: 'Delete a medium folder',
			},
			{ name: 'Delete Page Folder', value: 'deletePageFolder', action: 'Delete a page folder' },
			{
				name: 'Delete Page Reference Folder',
				value: 'deletePageReferenceFolder',
				action: 'Delete a page reference folder',
			},
			{
				name: 'Delete Template Folder',
				value: 'deleteTemplateFolder',
				action: 'Delete a template folder',
			},
			{
				name: 'Get Medium Folder',
				value: 'getMediumFolder',
				action: 'Get a medium folder by path',
			},
			{ name: 'Get Page Folder', value: 'getPageFolder', action: 'Get a page folder by path' },
			{
				name: 'Get Page Reference Folder',
				value: 'getPageReferenceFolder',
				action: 'Get a page reference folder by path',
			},
			{
				name: 'Get Template Folder',
				value: 'getTemplateFolder',
				action: 'Get a template folder by path',
			},
			{
				name: 'Update Medium Folder',
				value: 'updateMediumFolder',
				action: 'Update a medium folder',
			},
			{
				name: 'Update Page Folder',
				value: 'updatePageFolder',
				action: 'Update a page folder',
			},
			{
				name: 'Update Page Reference Folder',
				value: 'updatePageReferenceFolder',
				action: 'Update a page reference folder',
			},
			{
				name: 'Update Template Folder',
				value: 'updateTemplateFolder',
				action: 'Update a template folder',
			},
		],
	},
	{
		displayName: 'Template Store',
		name: 'container',
		type: 'options',
		required: true,
		default: 'page-templates',
		displayOptions: { show: { resource: ['folder'], operation: templateFolderOperations } },
		description: 'The template store the folder belongs to',
		options: [
			{ name: 'Format Templates', value: 'format-templates' },
			{ name: 'Link Templates', value: 'link-templates' },
			{ name: 'Page Templates', value: 'page-templates' },
			{ name: 'Schemas', value: 'schemas' },
			{ name: 'Scripts', value: 'scripts' },
			{ name: 'Section Templates', value: 'section-templates' },
		],
	},
	folderLocatorField(
		'folderPath',
		'Folder Name or ID',
		'The folder inside the store. Choose from the list, or specify a path using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		'searchFolders',
		{ resource: ['folder'], operation: otherOperations },
		'e.g. /products',
	),
	folderLocatorField(
		'folderPath',
		'Parent Folder Name or ID',
		'The folder in which the new folder is created. Choose from the list, or specify a path using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		'searchFolders',
		{ resource: ['folder'], operation: createOperations },
		'e.g. /products',
	),
	{
		displayName: 'UID',
		name: 'uid',
		type: 'string',
		required: true,
		default: '',
		displayOptions: { show: { resource: ['folder'], operation: createOperations } },
		description: 'The UID of the new folder, which is its name in the store',
	},
	{
		displayName: 'Display Names',
		name: 'displayNames',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		default: {},
		placeholder: 'Add Display Name',
		displayOptions: { show: { resource: ['folder'], operation: createOperations } },
		description: 'Display names of the new folder, one per language, none by default',
		options: [
			{
				displayName: 'Display Name',
				name: 'entry',
				values: [
					{
						displayName: 'Language Name or ID',
						name: 'language',
						type: 'resourceLocator',
						default: { mode: 'list', value: '' },
						description:
							'The project language of this name. Choose from the list, or specify an abbreviation using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
						modes: [
							{
								displayName: 'From List',
								name: 'list',
								type: 'list',
								typeOptions: { searchListMethod: 'searchLanguages', searchable: true },
							},
							{
								displayName: 'By ID',
								name: 'id',
								type: 'string',
								placeholder: 'e.g. DE',
							},
						],
					},
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
						description: 'The display name in this language',
					},
				],
			},
		],
	},
	{
		displayName: 'Index',
		name: 'index',
		type: 'string',
		default: '',
		placeholder: 'e.g. 0',
		displayOptions: { show: { resource: ['folder'], operation: createOperations } },
		description: '0-based position among the siblings of the parent folder, empty to append',
	},
	{
		displayName: 'Recursive',
		name: 'recursive',
		type: 'boolean',
		default: false,
		displayOptions: { show: { resource: ['folder'], operation: deleteOperations } },
		description: 'Whether to also delete everything inside the folder',
	},
	{
		displayName: 'Ignore References',
		name: 'ignoreReferences',
		type: 'boolean',
		default: false,
		displayOptions: { show: { resource: ['folder'], operation: deleteOperations } },
		description: 'Whether to delete the folder even if its content is still referenced',
	},
	{
		displayName: 'New Name',
		name: 'name',
		type: 'string',
		default: '',
		displayOptions: { show: { resource: ['folder'], operation: updateOperations } },
		description: 'The new display name, empty to keep it (needs a language)',
	},
	{
		displayName: 'Language Name or ID',
		name: 'language',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		displayOptions: { show: { resource: ['folder'], operation: updateOperations } },
		description:
			'The project language of the new name. Choose from the list, or specify an abbreviation using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'searchLanguages', searchable: true },
			},
			{ displayName: 'By ID', name: 'id', type: 'string', placeholder: 'e.g. DE' },
		],
	},
	parentFolderField({ resource: ['folder'], operation: updateOperations }),
	{
		displayName: 'Index',
		name: 'index',
		type: 'string',
		default: '',
		placeholder: 'e.g. 0',
		displayOptions: { show: { resource: ['folder'], operation: updateOperations } },
		description: '0-based final position among the siblings in the target folder, empty to keep it',
	},
	{
		displayName: 'Navigation Languages',
		name: 'languages',
		type: 'json',
		default: '',
		placeholder: '{"DE": {"label": "Shop", "visible": true, "showInSitemap": true}}',
		displayOptions: {
			show: {
				resource: ['folder'],
				operation: ['createPageReferenceFolder', 'updatePageReferenceFolder'],
			},
		},
		description:
			'Navigation settings per language abbreviation as a JSON object, only listed languages are changed',
	},
];
