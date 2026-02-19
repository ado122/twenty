import { isString } from 'class-validator';
import { FieldMetadataType } from 'twenty-shared/types';
import {
  evalFromContext,
  isDefined,
  resolveRichTextVariables,
} from 'twenty-shared/utils';

import { findManyFlatEntityByIdInFlatEntityMaps } from 'src/engine/metadata-modules/flat-entity/utils/find-many-flat-entity-by-id-in-flat-entity-maps.util';
import { type ObjectMetadataInfo } from 'src/modules/workflow/common/workspace-services/workflow-common.workspace-service';

const VARIABLE_TAG_PATTERN =
  /\{"type":"variableTag","attrs":\{"variable":"(\{\{[^{}]+\}\})"\}\}|\{"attrs":\{"variable":"(\{\{[^{}]+\}\})"\},"type":"variableTag"\}/;

const tryResolveAsFullRichTextReplacement = (
  blocknote: string,
  context: Record<string, unknown>,
): { blocknote: string; markdown: string | null } | null => {
  try {
    const parsed = JSON.parse(blocknote);
    const blocks = Array.isArray(parsed) ? parsed : parsed?.content;

    if (!Array.isArray(blocks) || blocks.length !== 1) {
      return null;
    }

    const block = blocks[0];
    const content = block?.content;

    if (!Array.isArray(content) || content.length !== 1) {
      return null;
    }

    const node = content[0];

    if (node?.type !== 'variableTag' || !node?.attrs?.variable) {
      return null;
    }

    const match = String(node.attrs.variable).match(/^\{\{[^{}]+\}\}$/);

    if (!match) {
      return null;
    }

    const resolvedValue = evalFromContext(node.attrs.variable, context);

    if (!isDefined(resolvedValue)) {
      return null;
    }

    // Composite rich text object with blocknote and markdown
    if (
      typeof resolvedValue === 'object' &&
      resolvedValue !== null &&
      'blocknote' in resolvedValue &&
      isString(resolvedValue.blocknote)
    ) {
      return {
        blocknote: resolvedValue.blocknote,
        markdown:
          'markdown' in resolvedValue && isString(resolvedValue.markdown)
            ? resolvedValue.markdown
            : null,
      };
    }

    // String that is valid BlockNote JSON
    if (isString(resolvedValue)) {
      try {
        const parsedResolved = JSON.parse(resolvedValue);

        if (
          Array.isArray(parsedResolved) &&
          parsedResolved.length > 0 &&
          typeof parsedResolved[0] === 'object' &&
          parsedResolved[0] !== null &&
          'type' in parsedResolved[0]
        ) {
          return { blocknote: resolvedValue, markdown: null };
        }
      } catch {
        // Not valid JSON, fall through
      }
    }

    return null;
  } catch {
    return null;
  }
};

export const resolveRichTextFieldsInRecord = (
  objectRecord: Record<string, unknown>,
  objectMetadataInfo: ObjectMetadataInfo,
  context: Record<string, unknown>,
): Record<string, unknown> => {
  const { flatObjectMetadata, flatFieldMetadataMaps } = objectMetadataInfo;

  const richTextFieldNames = findManyFlatEntityByIdInFlatEntityMaps({
    flatEntityIds: flatObjectMetadata.fieldIds,
    flatEntityMaps: flatFieldMetadataMaps,
  })
    .filter((field) => field?.type === FieldMetadataType.RICH_TEXT_V2)
    .map((field) => field?.name)
    .filter(isDefined);

  const resolvedRecord = { ...objectRecord };

  for (const fieldName of richTextFieldNames) {
    const fieldValue = resolvedRecord[fieldName];

    if (
      isDefined(fieldValue) &&
      'blocknote' in fieldValue &&
      isString(fieldValue.blocknote)
    ) {
      const richTextValue = fieldValue as {
        blocknote: string;
        markdown?: string;
      };

      if (VARIABLE_TAG_PATTERN.test(richTextValue.blocknote)) {
        const fullReplacement = tryResolveAsFullRichTextReplacement(
          richTextValue.blocknote,
          context,
        );

        if (fullReplacement) {
          resolvedRecord[fieldName] = {
            ...richTextValue,
            blocknote: fullReplacement.blocknote,
            markdown: fullReplacement.markdown ?? richTextValue.markdown,
          };
          continue;
        }
      }

      resolvedRecord[fieldName] = {
        ...richTextValue,
        blocknote: resolveRichTextVariables(richTextValue.blocknote, context),
      };
    }
  }

  return resolvedRecord;
};
