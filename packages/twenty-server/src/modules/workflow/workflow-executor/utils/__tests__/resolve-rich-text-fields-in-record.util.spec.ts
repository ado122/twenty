import { FieldMetadataType } from 'twenty-shared/types';

import { type ObjectMetadataInfo } from 'src/modules/workflow/common/workspace-services/workflow-common.workspace-service';
import { resolveRichTextFieldsInRecord } from 'src/modules/workflow/workflow-executor/utils/resolve-rich-text-fields-in-record.util';

jest.mock(
  'src/engine/metadata-modules/flat-entity/utils/find-many-flat-entity-by-id-in-flat-entity-maps.util',
  () => ({
    findManyFlatEntityByIdInFlatEntityMaps: () => [
      { name: 'bodyV2', type: FieldMetadataType.RICH_TEXT_V2 },
    ],
  }),
);

const mockObjectMetadataInfo = {
  flatObjectMetadata: { fieldIds: ['field-1'] },
  flatFieldMetadataMaps: {},
  flatObjectMetadataMaps: {},
} as unknown as ObjectMetadataInfo;

describe('resolveRichTextFieldsInRecord', () => {
  it('should do full replacement when single variableTag resolves to composite { blocknote, markdown }', () => {
    const sourceBlocknote =
      '[{"type":"paragraph","content":[{"type":"text","text":"Hello World"}]}]';
    const sourceMarkdown = 'Hello World';

    const context = {
      step1: {
        bodyV2: {
          blocknote: sourceBlocknote,
          markdown: sourceMarkdown,
        },
      },
    };

    const record = {
      bodyV2: {
        blocknote:
          '[{"type":"paragraph","content":[{"type":"variableTag","attrs":{"variable":"{{step1.bodyV2}}"}}]}]',
        markdown: '',
      },
    };

    const result = resolveRichTextFieldsInRecord(
      record,
      mockObjectMetadataInfo,
      context,
    );

    const resolved = result.bodyV2 as { blocknote: string; markdown: string };

    expect(resolved.blocknote).toBe(sourceBlocknote);
    expect(resolved.markdown).toBe(sourceMarkdown);
  });

  it('should do full replacement when single variableTag resolves to a BlockNote JSON string', () => {
    const sourceBlocknote =
      '[{"type":"heading","content":[{"type":"text","text":"Title"}]}]';

    const context = {
      step1: {
        bodyV2: {
          blocknote: sourceBlocknote,
        },
      },
    };

    const record = {
      bodyV2: {
        blocknote:
          '[{"type":"paragraph","content":[{"type":"variableTag","attrs":{"variable":"{{step1.bodyV2.blocknote}}"}}]}]',
        markdown: '',
      },
    };

    const result = resolveRichTextFieldsInRecord(
      record,
      mockObjectMetadataInfo,
      context,
    );

    const resolved = result.bodyV2 as { blocknote: string; markdown: string };

    expect(resolved.blocknote).toBe(sourceBlocknote);
  });

  it('should fall through to inline resolution when single variableTag resolves to a plain string', () => {
    const context = {
      step1: {
        message: 'Hello World',
      },
    };

    const record = {
      bodyV2: {
        blocknote:
          '[{"type":"paragraph","content":[{"type":"variableTag","attrs":{"variable":"{{step1.message}}"}}]}]',
        markdown: '',
      },
    };

    const result = resolveRichTextFieldsInRecord(
      record,
      mockObjectMetadataInfo,
      context,
    );

    const resolved = result.bodyV2 as { blocknote: string };

    expect(resolved.blocknote).toBe(
      '[{"type":"paragraph","content":[{"type":"text","text":"Hello World"}]}]',
    );
  });

  it('should fall through to inline resolution when multiple variableTag nodes exist', () => {
    const context = {
      step1: {
        name: 'John',
        email: 'john@example.com',
      },
    };

    const record = {
      bodyV2: {
        blocknote:
          '[{"type":"paragraph","content":[{"type":"variableTag","attrs":{"variable":"{{step1.name}}"}},{"type":"text","text":" - "},{"type":"variableTag","attrs":{"variable":"{{step1.email}}"}}]}]',
        markdown: '',
      },
    };

    const result = resolveRichTextFieldsInRecord(
      record,
      mockObjectMetadataInfo,
      context,
    );

    const resolved = result.bodyV2 as { blocknote: string };

    expect(resolved.blocknote).toBe(
      '[{"type":"paragraph","content":[{"type":"text","text":"John"},{"type":"text","text":" - "},{"type":"text","text":"john@example.com"}]}]',
    );
  });

  it('should fall through to inline resolution when variableTag is mixed with text', () => {
    const context = {
      step1: {
        name: 'John',
      },
    };

    const record = {
      bodyV2: {
        blocknote:
          '[{"type":"paragraph","content":[{"type":"text","text":"Hello "},{"type":"variableTag","attrs":{"variable":"{{step1.name}}"}}]}]',
        markdown: '',
      },
    };

    const result = resolveRichTextFieldsInRecord(
      record,
      mockObjectMetadataInfo,
      context,
    );

    const resolved = result.bodyV2 as { blocknote: string };

    expect(resolved.blocknote).toBe(
      '[{"type":"paragraph","content":[{"type":"text","text":"Hello "},{"type":"text","text":"John"}]}]',
    );
  });
});
