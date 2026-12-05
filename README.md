# Anadolu'nun Tekinsiz Haritası

Anadolu folklor anlatılarını etkileşimli 3D harita ve dijital Grimoire ile sunan React, TypeScript ve Vite uygulaması.

## Kurulum ve çalıştırma

```bash
npm ci
npm run dev
```

Üretim derlemesi ve yerel önizleme:

```bash
npm run build
npm run preview
```

Folklor kayıtları `src/data/folkloreData.ts` içinde uygulamanın kullanacağı biçimdedir. `public/` altındaki harita ve portre dosyaları çalışma zamanında yüklenir.

## Veri atıfları

- Coğrafi sınırlar ve lisans bilgileri: [`src/data/geo/ATTRIBUTION.md`](src/data/geo/ATTRIBUTION.md)
- Arazi dokuları ve SRTM atfı: [`public/terrain/README.md`](public/terrain/README.md)
