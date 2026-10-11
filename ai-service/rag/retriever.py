"""
AutoOps RAG Retriever
Performs dense vector similarity search against ChromaDB playbooks and incidents.
"""

import logging
from typing import List, Dict, Any, Optional
from rag.knowledge_base import get_collection

logger = logging.getLogger(__name__)


async def query_similar_playbooks(query_text: str, n_results: int = 3) -> List[Dict[str, Any]]:
    """
    Query ChromaDB collection for top-n semantically similar playbooks or past incidents.
    Returns list of dicts with document, metadata, distance, similarity percentage, and matched id.
    """
    collection = get_collection()
    if collection is None:
        logger.warning("ChromaDB collection unavailable for query")
        return []

    try:
        count = await collection.count()
        if count == 0:
            return []

        results = await collection.query(
            query_texts=[query_text],
            n_results=min(n_results, count),
            include=["documents", "metadatas", "distances"],
        )

        docs = results.get("documents", [[]])[0]
        metas = results.get("metadatas", [[]])[0]
        distances = results.get("distances", [[]])[0]
        ids = results.get("ids", [[]])[0]

        matches = []
        for i in range(len(docs)):
            doc = docs[i]
            meta = metas[i] if i < len(metas) else {}
            dist = distances[i] if i < len(distances) else 1.0
            doc_id = ids[i] if i < len(ids) else f"doc-{i}"
            similarity = round(max(0.0, (1.0 - dist)) * 100, 1)

            matches.append({
                "id": doc_id,
                "document": doc,
                "metadata": meta,
                "distance": dist,
                "similarity": similarity,
                "type": meta.get("type", "playbook"),
            })

        return matches
    except Exception as e:
        logger.error(f"Error querying ChromaDB: {e}")
        return []


async def retrieve_context(error_text: str, n_results: int = 3) -> str:
    """
    Embed the error text and retrieve top-n similar knowledge base entries.
    Returns formatted string ready to inject directly into LLM prompts.
    """
    matches = await query_similar_playbooks(error_text, n_results=n_results)

    if not matches:
        collection = get_collection()
        if collection is None:
            return "[Knowledge base unavailable]"
        return "[No relevant context found in knowledge base]"

    context_parts = []
    for m in matches:
        context_parts.append(
            f"[{m['type'].upper()} — {m['similarity']}% match]\n{m['document']}"
        )

    return "\n\n---\n\n".join(context_parts)
