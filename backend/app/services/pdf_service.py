"""
PDF Text Extraction Service
Extracts text from PDF files and creates transcriptions at start_time=0 for LLM context
"""
import logging
import io
import requests
from typing import Optional
from urllib.parse import urlparse
import PyPDF2

logger = logging.getLogger(__name__)


class PDFService:
    """Service for extracting text from PDF files"""
    
    def __init__(self):
        self.max_text_length = 50000  # Limit extracted text to avoid very long transcriptions
    
    def extract_text_from_file(self, file_content: bytes) -> Optional[str]:
        """
        Extract text from PDF file content
        
        Args:
            file_content: PDF file as bytes
            
        Returns:
            Extracted text as string, or None if extraction fails
        """
        try:
            pdf_file = io.BytesIO(file_content)
            pdf_reader = PyPDF2.PdfReader(pdf_file)
            
            text_parts = []
            for page_num, page in enumerate(pdf_reader.pages):
                try:
                    page_text = page.extract_text()
                    if page_text:
                        text_parts.append(page_text)
                except Exception as e:
                    logger.warning(f"Error extracting text from page {page_num + 1}: {e}")
                    continue
            
            if not text_parts:
                logger.warning("No text extracted from PDF")
                return None
            
            full_text = "\n\n".join(text_parts)
            
            # Clean up text: remove excessive whitespace
            lines = full_text.split('\n')
            cleaned_lines = []
            for line in lines:
                cleaned_line = ' '.join(line.split())
                if cleaned_line:
                    cleaned_lines.append(cleaned_line)
            
            cleaned_text = '\n'.join(cleaned_lines)
            
            # Limit text length
            if len(cleaned_text) > self.max_text_length:
                cleaned_text = cleaned_text[:self.max_text_length]
                cleaned_text += "\n\n[Text truncated due to length limit]"
                logger.info(f"PDF text truncated to {self.max_text_length} characters")
            
            logger.info(f"✅ Extracted {len(cleaned_text)} characters from PDF ({len(pdf_reader.pages)} pages)")
            return cleaned_text
            
        except Exception as e:
            logger.error(f"Error extracting text from PDF: {e}")
            return None
    
    def extract_text_from_url(self, url: str) -> Optional[str]:
        """
        Download PDF from URL and extract text
        
        Args:
            url: URL to PDF file
            
        Returns:
            Extracted text as string, or None if extraction fails
        """
        try:
            logger.info(f"Downloading PDF from URL: {url}")
            
            # Validate URL
            parsed = urlparse(url)
            if not parsed.scheme or not parsed.netloc:
                logger.error(f"Invalid URL: {url}")
                return None
            
            # Download PDF
            response = requests.get(url, timeout=30, stream=True)
            response.raise_for_status()
            
            # Check content type
            content_type = response.headers.get('content-type', '').lower()
            if 'pdf' not in content_type and not url.lower().endswith('.pdf'):
                logger.warning(f"URL may not be a PDF (content-type: {content_type})")
            
            # Read PDF content
            pdf_content = response.content
            
            if len(pdf_content) == 0:
                logger.error("Downloaded PDF is empty")
                return None
            
            logger.info(f"Downloaded PDF: {len(pdf_content)} bytes")
            
            # Extract text
            return self.extract_text_from_file(pdf_content)
            
        except requests.exceptions.RequestException as e:
            logger.error(f"Error downloading PDF from URL: {e}")
            return None
        except Exception as e:
            logger.error(f"Error processing PDF from URL: {e}")
            return None
    
    def is_pdf_url(self, url: str) -> bool:
        """
        Check if URL points to a PDF file
        
        Args:
            url: URL to check
            
        Returns:
            True if URL appears to be a PDF
        """
        if not url:
            return False
        
        url_lower = url.lower()
        return url_lower.endswith('.pdf') or 'pdf' in url_lower
    
    def extract_text(self, source: str, is_url: bool = True) -> Optional[str]:
        """
        Extract text from PDF source (URL or file path)
        
        Args:
            source: PDF URL or file path
            is_url: True if source is a URL, False if it's a file path
            
        Returns:
            Extracted text as string, or None if extraction fails
        """
        if is_url:
            return self.extract_text_from_url(source)
        else:
            # For file paths, read the file first
            try:
                with open(source, 'rb') as f:
                    file_content = f.read()
                return self.extract_text_from_file(file_content)
            except Exception as e:
                logger.error(f"Error reading PDF file: {e}")
                return None


# Global instance
pdf_service = PDFService()

