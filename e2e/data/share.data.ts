export interface ShareData {
  readonly homeRoute: string;
  readonly shortText: string;
  readonly longText: string;
  readonly hashPrefix: string;
  readonly txtFilename: string;
  readonly messages: {
    readonly linkCopied: string;
    readonly receivedViaLink: string;
    readonly txtDownloaded: string;
  };
}

function createIncompressibleText(wordCount: number): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let seed = 0x12345678;
  const words: string[] = [];

  for (let i = 0; i < wordCount; i += 1) {
    let word = '';
    for (let j = 0; j < 10; j += 1) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      word += alphabet[seed % alphabet.length];
    }
    words.push(word);
  }

  return words.join(' ');
}

export function createShareData(): ShareData {
  return {
    homeRoute: '/',
    shortText: 'Texto curto compartilhado via fragmento de URL no Audile.',
    longText: createIncompressibleText(420),
    hashPrefix: '#t=',
    txtFilename: 'audile-texto.txt',
    messages: {
      linkCopied: 'Link copiado para compartilhar',
      receivedViaLink: 'Texto recebido via link',
      txtDownloaded: 'Texto longo: arquivo .txt baixado'
    }
  };
}
