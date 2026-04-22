export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  try {
    const signedRequest = req.body.signed_request;

    if (!signedRequest) {
      return res.status(400).json({ error: 'Missing signed_request' });
    }

    const [encodedSig, payload] = signedRequest.split('.');
    const decodedPayload = JSON.parse(
      Buffer.from(payload, 'base64').toString()
    );

    const userId = decodedPayload.user_id;

    console.log('Delete request for user:', userId);

    const confirmationCode = `del_${userId}_${Date.now()}`;

    return res.status(200).json({
      url: `https://yourdomain.com/deletion-status?code=${confirmationCode}`,
      confirmation_code: confirmationCode
    });

  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Server error' });
  }
}
// deploy trigger
