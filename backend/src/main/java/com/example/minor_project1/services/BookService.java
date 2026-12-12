package com.example.minor_project1.services;

import com.example.minor_project1.dtos.CreateBookRequest;
import com.example.minor_project1.models.Author;
import com.example.minor_project1.models.Book;
import com.example.minor_project1.repositories.BookRepository;
import com.example.minor_project1.repositories.BorrowRequestRepository;
import com.example.minor_project1.repositories.TransactionRepository;
import jakarta.validation.ValidationException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.List;

@Service
public class BookService {

    @Autowired
    AuthorService authorService;

    @Autowired
    BookRepository bookRepository;

    @Autowired
    TransactionRepository transactionRepository;

    @Autowired
    BorrowRequestRepository borrowRequestRepository;

    public Book create(CreateBookRequest createBookRequest){

        Book book = createBookRequest.convertToBook();
        Author author = book.getAuthor();
        author = this.authorService.getOrCreate(author);

        book.setAuthor(author);
        return this.bookRepository.save(book);
    }

    public Book create(Book book){
        Author author = book.getAuthor();

        if(author != null && author.getId() == null) {
            author = this.authorService.getOrCreate(author);
            book.setAuthor(author);
        }

        return this.bookRepository.save(book);
    }

    public List<Book> createBulk(List<CreateBookRequest> requests) {
        if (requests == null || requests.isEmpty()) {
            return new ArrayList<>();
        }
        List<Book> created = new ArrayList<>(requests.size());
        for (CreateBookRequest req : requests) {
            if (req != null) {
                created.add(this.create(req));
            }
        }
        return created;
    }

    public Book findById(Integer bookId){
        return this.bookRepository.findById(bookId).orElse(null);
    }

    public List<Book> findBooksIssued(Integer studentId){
        return this.bookRepository.findByStudentId(studentId);
    }

    public List<Book> findByName(String name) {
        return this.bookRepository.findByName(name);
    }

    public List<Book> findByGenre(String genre) {
        if (genre == null || genre.trim().isEmpty() || "ALL".equalsIgnoreCase(genre.trim())) {
            return this.bookRepository.findAll();
        }
        return this.bookRepository.findByGenre(genre.trim().toUpperCase().replace(' ', '_'));
    }

    public List<Book> findAll() {
        return this.bookRepository.findAll();
    }

    public List<String> findDistinctGenres() {
        return this.bookRepository.findDistinctGenres();
    }

    @Transactional
    public void deleteBook(Integer bookId) {
        Book book = this.bookRepository.findById(bookId)
                .orElseThrow(() -> new ValidationException("Book not found with ID #" + bookId));

        if (book.getStudent() != null) {
            throw new ValidationException(
                    "Cannot delete book #" + bookId + " ('" + book.getName() + "') because it is currently issued to a student. Please return it first."
            );
        }

        String title = book.getName();
        this.transactionRepository.unlinkBookByBookId(bookId);
        this.borrowRequestRepository.deletePendingByBookId(bookId);
        this.bookRepository.delete(book);

        if (title != null && !title.trim().isEmpty()) {
            List<Book> remainingCopies = this.bookRepository.findByName(title);
            if (remainingCopies == null || remainingCopies.isEmpty()) {
                this.borrowRequestRepository.deletePendingByBookName(title);
            }
        }
    }

    @Transactional
    public int deleteBooksByTitle(String title) {
        if (title == null || title.trim().isEmpty()) {
            throw new ValidationException("Book title is required");
        }
        String normTitle = title.trim().toLowerCase();
        List<Book> matching = this.bookRepository.findAll().stream()
                .filter(b -> b.getName() != null && b.getName().trim().toLowerCase().equals(normTitle))
                .toList();

        if (matching.isEmpty()) {
            throw new ValidationException("No books found matching title: " + title);
        }

        long issuedCount = matching.stream().filter(b -> b.getStudent() != null).count();
        if (issuedCount > 0) {
            throw new ValidationException(
                    "Cannot delete '" + title + "' because " + issuedCount + " copy/copies are currently issued to students. Return them first."
            );
        }

        for (Book b : matching) {
            this.transactionRepository.unlinkBookByBookId(b.getId());
            this.borrowRequestRepository.deletePendingByBookId(b.getId());
        }
        this.borrowRequestRepository.deletePendingByBookName(title);
        this.bookRepository.deleteAll(matching);
        return matching.size();
    }

}
