const PRODUCT_ID = process.argv[2]; 
const USER_ID = 1;
const CONCURRENT_REQUESTS = 50;

if (!PRODUCT_ID) {
  console.error('Usage: node test/concurrency-test.js <productId>');
  process.exit(1);
}

async function placeOrder(i) {
  const res = await fetch('http://localhost:3000/orders/neworder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      userId: USER_ID,
      items: [{ productId: Number(PRODUCT_ID), quantity: 1 }],
    }),
  });

  const body = await res.json();
  return { request: i, status: res.status, body };
}

async function main() {
  const requests = Array.from({ length: CONCURRENT_REQUESTS }, (_, i) => placeOrder(i));
  const results = await Promise.all(requests);

  const succeeded = results.filter((r) => r.status === 201);
  const failed = results.filter((r) => r.status !== 201);

  console.log(`Succeeded: ${succeeded.length}`);
  console.log(`Failed: ${failed.length}`);

  if (succeeded.length !== 1) {
    console.log('\n⚠️  Expected exactly 1 success — overselling or under-selling occurred!');
    console.log('Succeeded order IDs:', succeeded.map((r) => r.body.id));
  } else {
    console.log('\n✅ Exactly one order succeeded, as expected.');
  }

  console.log('\nSample failure reason:', failed[0]?.body);
}

main();