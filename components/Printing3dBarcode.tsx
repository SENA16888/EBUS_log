import React, { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { isPrintingBarcode } from '../services/printing3dService';

export function Printing3dBarcode({ value, large = false }: { value: string; large?: boolean }) {
  const ref = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (ref.current && isPrintingBarcode(value)) JsBarcode(ref.current, value, {
      format: 'CODE128', width: 3, height: large ? 120 : 65, displayValue: true,
      fontSize: 24, margin: 24, textMargin: 8, background: '#fff', lineColor: '#000'
    });
  }, [value, large]);
  return <svg ref={ref} role="img" aria-label={`Barcode ${value}`} className={`mx-auto w-full max-w-lg ${large ? 'max-h-64' : 'max-h-36'}`} />;
}

export function printing3dBarcodeBlob(barcode: string): Promise<Blob> {
  if (!isPrintingBarcode(barcode)) return Promise.reject(new Error('Barcode không hợp lệ.'));
  const canvas = document.createElement('canvas');
  JsBarcode(canvas, barcode, { format: 'CODE128', width: 4, height: 180, fontSize: 34, textMargin: 16, margin: 35, displayValue: true, background: '#fff', lineColor: '#000' });
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Chưa tạo được ảnh barcode.')), 'image/png'));
}

export function downloadPrinting3dBarcode(blob: Blob, barcode: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url; link.download = `the-in-3d-${barcode}.png`;
  document.body.appendChild(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
