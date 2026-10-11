"""
AutoOps RAG Package
Retrieval-Augmented Generation module for SRE root-cause diagnosis.
"""

from rag.playbooks import PLAYBOOKS
from rag.knowledge_base import (
    COLLECTION_NAME,
    init_chroma,
    store_document,
    seed_knowledge_base,
    get_client,
    get_collection,
)
from rag.retriever import (
    retrieve_context,
    query_similar_playbooks,
)
from rag.model import (
    RAGModel,
    rag_model,
)

# Aliases for convenience
init_rag = init_chroma
check_incident_data = rag_model.check_incident_data

__all__ = [
    "RAGModel",
    "rag_model",
    "init_chroma",
    "init_rag",
    "retrieve_context",
    "check_incident_data",
    "query_similar_playbooks",
    "store_document",
    "seed_knowledge_base",
    "COLLECTION_NAME",
    "PLAYBOOKS",
    "get_client",
    "get_collection",
]
