/**
 * Shared helpers for Purchase Order PDF & Invoice file preview/download
 * and normalized invoice metadata extraction.
 */

export const getOrderInvoiceMeta = (order) => {
  if (!order) return null;
  const inv = order.invoice && typeof order.invoice === 'object' ? order.invoice : {};
  const invoiceNumber = inv.invoiceNumber || order.invoiceNumber || '';
  const invoiceDate = inv.invoiceDate || order.invoiceDate || '';
  const invoiceAmount = inv.invoiceAmount ?? order.invoiceAmount ?? null;
  const remarks = inv.remarks || order.invoiceRemarks || '';
  const fileUrl = inv.fileUrl || inv.url || order.invoiceFileUrl || order.invoiceUrl || '';
  const fileName = inv.fileName || inv.originalName || order.invoiceFileName || '';
  const mimeType = inv.mimeType || inv.contentType || '';
  const uploadedAt = inv.uploadedAt || inv.updatedAt || order.billedAt || '';
  const uploadedBy = inv.uploadedBy || order.billedBy || null;

  const hasInvoice = Boolean(
    invoiceNumber ||
      fileUrl ||
      fileName ||
      order.invoiceFile ||
      inv._id ||
      (order.status || '').toUpperCase() === 'BILLED'
  );

  if (!hasInvoice) return null;

  return {
    invoiceNumber,
    invoiceDate,
    invoiceAmount,
    remarks,
    fileUrl,
    fileName,
    mimeType,
    uploadedAt,
    uploadedBy
  };
};

export const hasAttachedInvoice = (order) => Boolean(getOrderInvoiceMeta(order));

/**
 * Opens a blob (PDF or image) or JSON-wrapped URL response in a new browser tab.
 */
export const openPoFilePreview = async ({
  fetchApi,
  orderId,
  documentLabel = 'Document',
  fallbackMime = 'application/pdf',
  toast
}) => {
  const previewWindow = window.open('', '_blank');
  if (previewWindow) {
    previewWindow.opener = null;
  }

  const openUrlInTab = (targetUrl) => {
    if (previewWindow && !previewWindow.closed) {
      previewWindow.location.href = targetUrl;
    } else {
      const link = document.createElement('a');
      link.href = targetUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      link.remove();
    }
  };

  try {
    const response = await fetchApi(orderId);
    const contentType = (response.headers?.['content-type'] || response.data?.type || '').toLowerCase();

    if (contentType.includes('application/json') && response.data instanceof Blob) {
      const text = await response.data.text();
      const json = JSON.parse(text);
      if (json?.success === false) {
        throw new Error(json.message || `Failed to load ${documentLabel}.`);
      }

      const fileUrl =
        json?.url ||
        json?.fileUrl ||
        json?.pdfUrl ||
        json?.invoiceUrl ||
        json?.data?.url ||
        json?.data?.fileUrl ||
        json?.data?.pdfUrl;
      if (fileUrl) {
        openUrlInTab(fileUrl);
        toast?.success(`Opened ${documentLabel}.`);
        return;
      }

      throw new Error(json?.message || `Unexpected ${documentLabel} response format.`);
    }

    const blobType = response.data instanceof Blob && response.data.type
      ? response.data.type
      : (contentType.split(';')[0] || fallbackMime);

    const fileBlob = response.data instanceof Blob
      ? (response.data.type ? response.data : new Blob([response.data], { type: blobType }))
      : new Blob([response.data], { type: blobType });

    const blobUrl = URL.createObjectURL(fileBlob);
    openUrlInTab(blobUrl);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);
    toast?.success(`Opened ${documentLabel}.`);
  } catch (err) {
    if (previewWindow && !previewWindow.closed) {
      previewWindow.close();
    }
    console.error(`Preview ${documentLabel} error:`, err);
    let message = err?.message || `Failed to open ${documentLabel}.`;
    if (err?.response?.data instanceof Blob) {
      try {
        const errText = await err.response.data.text();
        const parsed = JSON.parse(errText);
        if (parsed?.message) message = parsed.message;
      } catch {
        // ignore non-JSON blob error
      }
    } else if (err?.response?.data?.message) {
      message = err.response.data.message;
    }
    toast?.error(message);
  }
};
