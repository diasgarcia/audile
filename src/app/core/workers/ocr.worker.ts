/// <reference lib="webworker" />

import { registrarManipuladorWorkerOcr } from '../utils/ocr-worker-host/ocr-worker-host.util';
import { buscarAssetOcrComCache, importarOnnxRuntime } from '../utils/paddle-ocr/paddle-ocr.util';

registrarManipuladorWorkerOcr(self, importarOnnxRuntime, buscarAssetOcrComCache);
