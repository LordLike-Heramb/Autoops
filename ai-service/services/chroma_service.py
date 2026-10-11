"""
ChromaDB Service (Backward Compatibility Wrapper)
Delegates all vector storage and retrieval operations to the AutoOps RAG module (`rag/`).
"""

import logging
from rag import (
    COLLECTION_NAME,
    init_chroma,
    retrieve_context,
    store_document,
    seed_knowledge_base,
    get_client,
    get_collection,
)
from rag.knowledge_base import _client, _collection

logger = logging.getLogger(__name__)

__all__ = [
    "COLLECTION_NAME",
    "init_chroma",
    "retrieve_context",
    "store_document",
    "seed_knowledge_base",
    "_client",
    "_collection",
]
