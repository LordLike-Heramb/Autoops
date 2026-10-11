"""
AutoOps RAG Knowledge Base
Manages ChromaDB vector database connection, collections, and document indexing.
"""

import os
import logging
import chromadb
from typing import Optional
from rag.playbooks import PLAYBOOKS

logger = logging.getLogger(__name__)

COLLECTION_NAME = "knowledge_base"

_client: Optional[chromadb.AsyncHttpClient] = None
_collection = None


def get_client() -> Optional[chromadb.AsyncHttpClient]:
    """Return the global ChromaDB client instance."""
    return _client


def get_collection():
    """Return the global ChromaDB collection instance."""
    return _collection


async def init_chroma():
    """Initialize ChromaDB async HTTP client and knowledge_base collection."""
    global _client, _collection

    host = os.getenv("CHROMA_HOST", "chromadb")
    port = int(os.getenv("CHROMA_PORT", "8000"))

    try:
        _client = await chromadb.AsyncHttpClient(host=host, port=port)
        _collection = await _client.get_or_create_collection(
            name=COLLECTION_NAME,
            metadata={"hnsw:space": "cosine"},
        )
        count = await _collection.count()
        logger.info(f"✅  ChromaDB ready — collection '{COLLECTION_NAME}' has {count} documents")

        if count == 0:
            logger.info("📚  Knowledge base empty — seeding now...")
            await seed_knowledge_base()
    except Exception as e:
        logger.error(f"❌  ChromaDB init failed: {e}")


async def store_document(doc_id: str, text: str, metadata: dict):
    """Store or update a document in the ChromaDB knowledge base."""
    global _collection
    if _collection is None:
        logger.warning(f"Cannot store document {doc_id}: ChromaDB collection not initialized")
        return
    await _collection.upsert(
        ids=[doc_id],
        documents=[text],
        metadatas=[metadata],
    )


async def seed_knowledge_base():
    """Seed ChromaDB with verified SRE playbooks and synthetic past incident postmortems."""
    global _collection
    if _collection is None:
        logger.warning("Cannot seed knowledge base: ChromaDB collection not initialized")
        return

    for p in PLAYBOOKS:
        await store_document(
            doc_id=p["id"],
            text=p["text"],
            metadata={"type": p["type"], "tags": p["tags"]},
        )

    logger.info(f"✅  Seeded {len(PLAYBOOKS)} documents into ChromaDB knowledge base")
