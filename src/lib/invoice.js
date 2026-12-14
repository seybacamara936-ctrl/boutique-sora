// Facture PDF d'une commande (jsPDF chargé seulement quand on en a besoin)
import { CONFIG, STATUS } from './config'
import { fcfa } from './supabase'

export async function downloadInvoice(o) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')])
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const ink = [20, 20, 19], mute = [139, 138, 133]

  doc.setFont('helvetica', 'bold').setFontSize(20).setTextColor(...ink)
  doc.text(CONFIG.brand, 20, 24, { charSpace: 2 })
  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...mute)
  doc.text(CONFIG.sub + '  ·  Bamako, Mali  ·  WhatsApp +' + CONFIG.whatsapp, 20, 30)

  doc.setFontSize(22).setTextColor(...ink).text('Facture', 190, 24, { align: 'right' })
  doc.setFontSize(9).setTextColor(...mute)
  doc.text(`N° ${String(o.id).padStart(5, '0')}`, 190, 30, { align: 'right' })
  doc.text(new Date(o.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }), 190, 35, { align: 'right' })

  doc.setDrawColor(221, 220, 214).line(20, 42, 190, 42)
  doc.setFontSize(8).text('CLIENT', 20, 50)
  doc.text('LIVRAISON ET PAIEMENT', 110, 50)
  doc.setFontSize(10).setTextColor(...ink)
  doc.text([o.customer_name, o.phone, o.address], 20, 56)
  doc.text([o.delivery_zone || '-', o.payment + (o.paid ? ' (payé)' : ''), 'Statut : ' + STATUS[o.status]], 110, 56)

  autoTable(doc, {
    startY: 76,
    head: [['Article', 'Taille', 'Qté', 'Prix unitaire', 'Total']],
    body: o.order_items.map((x) => [x.name + (x.color ? ' · ' + x.color : ''), x.size || '-', x.qty, fcfa(x.unit_price), fcfa(x.unit_price * x.qty)]),
    theme: 'plain',
    styles: { font: 'helvetica', fontSize: 9, textColor: ink, cellPadding: 3 },
    headStyles: { fillColor: [238, 237, 232], fontStyle: 'bold' },
    columnStyles: { 2: { halign: 'center' }, 3: { halign: 'right' }, 4: { halign: 'right' } },
    margin: { left: 20, right: 20 },
  })

  let y = doc.lastAutoTable.finalY + 8
  const row = (label, val, bold = false) => {
    doc.setFont('helvetica', bold ? 'bold' : 'normal').setFontSize(bold ? 12 : 10)
    doc.text(label, 140, y, { align: 'right' }); doc.text(val, 190, y, { align: 'right' }); y += bold ? 9 : 6
  }
  row('Sous-total', fcfa(o.subtotal || o.total))
  if (o.discount) row(o.promo_code && o.promo_code !== 'remise' ? `Code promo ${o.promo_code}` : 'Remise', '- ' + fcfa(o.discount))
  if (o.amount_paid > 0 && o.amount_paid < o.total) { row('Déjà payé', fcfa(o.amount_paid)); row('Reste à payer', fcfa(o.total - o.amount_paid)) }
  if (o.channel !== 'magasin' && o.delivery_zone !== 'Boutique') row('Livraison', o.delivery_fee ? fcfa(o.delivery_fee) : 'Offerte')
  doc.line(110, y - 3, 190, y - 3); y += 3
  row('Total', fcfa(o.total), true)

  doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(...mute)
  doc.text('Merci pour ta commande ! Pour toute question, écris-nous sur WhatsApp.', 105, 280, { align: 'center' })
  doc.save(`facture-${CONFIG.brand.toLowerCase()}-${o.id}.pdf`)
}

// Export Excel de toutes les commandes
export async function exportOrders(orders) {
  const { default: writeXlsxFile } = await import('write-excel-file/browser')
  const H = (v) => ({ value: v, fontWeight: 'bold' })
  const rows = [[H('N°'), H('Date'), H('Client'), H('Téléphone'), H('Adresse'), H('Zone'), H('Articles'), H('Sous-total'), H('Remise'), H('Livraison'), H('Total'), H('Paiement'), H('Encaissé'), H('Statut'), H('Canal')]]
  orders.forEach((o) => rows.push([
    { type: Number, value: o.id },
    { type: Date, value: new Date(o.created_at), format: 'dd/mm/yyyy hh:mm' },
    { value: o.customer_name }, { value: o.phone }, { value: o.address }, { value: o.delivery_zone || '' },
    { value: o.order_items.map((x) => `${x.qty} x ${x.name}${x.color ? ' ' + x.color : ''} (${x.size || 'taille unique'})`).join(', ') },
    { type: Number, value: o.subtotal || o.total }, { type: Number, value: o.discount || 0 },
    { type: Number, value: o.delivery_fee || 0 }, { type: Number, value: o.total },
    { value: o.payment }, { type: Number, value: o.amount_paid || 0 }, { value: STATUS[o.status] }, { value: o.channel === 'magasin' ? 'Boutique' : 'En ligne' },
  ]))
  await writeXlsxFile(rows, {
    fileName: `commandes-${CONFIG.brand.toLowerCase()}-${new Date().toLocaleDateString('fr-CA')}.xlsx`,
    columns: [8, 16, 20, 14, 22, 20, 50, 12, 10, 10, 12, 16, 12, 14, 12].map((width) => ({ width })),
  })
}
