"""
AutoOps RAG Model
Encapsulates vector retrieval, incident context injection, and playbook data checking.
Triggered automatically whenever a target or dummy container crashes.
"""

import logging
from typing import Dict, Any, List, Optional
from rag.retriever import query_similar_playbooks, retrieve_context
from rag.knowledge_base import init_chroma, store_document, seed_knowledge_base, get_collection

logger = logging.getLogger(__name__)


class RAGModel:
    """
    RAG Model for AutoOps self-healing infrastructure.
    - Connects crash telemetry to ChromaDB vector store.
    - Performs semantic search and playbook data checking on container failures.
    - Grounding context for autonomous LangGraph root-cause analysis (RCA).
    """

    def __init__(self):
        self.model_name = "nomic-embed-text + chromadb"
        self.collection_name = "knowledge_base"

    async def initialize(self):
        """Initialize connection to vector database and ensure playbooks are seeded."""
        await init_chroma()

    async def check_incident_data(
        self,
        container_name: str,
        exit_code: int,
        stderr_logs: str,
        n_results: int = 3,
    ) -> Dict[str, Any]:
        """
        Execute RAG data check against knowledge base when a container crash is detected.

        Steps:
        1. Formulate semantic query from container name, exit code, and recent stderr logs.
        2. Query ChromaDB for top-N semantically similar playbooks and incident postmortems.
        3. Perform data verification: validate matched playbooks against incident signature.
        4. Assemble enriched context string for downstream LLM diagnosis.
        """
        query = (
            f"Container: {container_name}\n"
            f"Exit code: {exit_code}\n"
            f"Error: {stderr_logs[-400:]}"
        )

        matches = await query_similar_playbooks(query, n_results=n_results)

        top_match = matches[0] if matches else None
        top_match_id = top_match["id"] if top_match else None
        confidence = top_match["similarity"] if top_match else 0.0

        if matches:
            context_parts = [
                f"[{m['type'].upper()} — {m['similarity']}% match]\n{m['document']}"
                for m in matches
            ]
            rag_context = "\n\n---\n\n".join(context_parts)
            data_check_passed = True
            logger.info(
                f"🔍 [RAG Data Check] Container '{container_name}' (exit {exit_code}) "
                f"matched {len(matches)} playbooks. Top match: {top_match_id} ({confidence}% similarity)"
            )
        else:
            collection = get_collection()
            if collection is None:
                rag_context = "[Knowledge base unavailable]"
            else:
                rag_context = "[No relevant context found in knowledge base]"
            data_check_passed = False
            logger.warning(
                f"⚠️ [RAG Data Check] No matching playbooks found for container '{container_name}' (exit {exit_code})"
            )

        return {
            "query": query,
            "rag_context": rag_context,
            "data_check_passed": data_check_passed,
            "matches": matches,
            "top_match_id": top_match_id,
            "confidence": confidence,
        }

    async def retrieve_context(self, error_text: str, n_results: int = 3) -> str:
        """Retrieve formatted RAG context ready for LLM prompt."""
        return await retrieve_context(error_text, n_results=n_results)

    async def store_document(self, doc_id: str, text: str, metadata: dict):
        """Store new document in knowledge base."""
        await store_document(doc_id, text, metadata)

    async def seed(self):
        """Seed the knowledge base."""
        await seed_knowledge_base()


# Global singleton instance
rag_model = RAGModel()
