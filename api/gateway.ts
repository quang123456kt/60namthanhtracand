import { runPreview } from '../src/server/previewHandler.ts';
import { blobStorage } from '../src/server/previewStorage.ts';

export default {
  fetch(request: Request) {
    return runPreview(request, blobStorage);
  }
};
