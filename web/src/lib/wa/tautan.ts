// Tautan chat WhatsApp ke ibu dengan sapaan pembuka, agar ibu tahu siapa yang menghubungi.
export function tautanWaIbu(nomor: string, namaIbu: string) {
  const sapaan = `Halo Ibu ${namaIbu}, saya bidan dari Puskesmas yang mendampingi masa nifas Ibu (SI-NIFA Surabaya).`;
  return `https://wa.me/${nomor.replace(/\D/g, "")}?text=${encodeURIComponent(sapaan)}`;
}
