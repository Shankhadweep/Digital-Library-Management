package com.example.minor_project1.services;

import com.example.minor_project1.dtos.CreateBookRequest;
import com.example.minor_project1.models.Author;
import com.example.minor_project1.models.Book;
import com.example.minor_project1.repositories.BookRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;

@Service
public class BookService {

    @Autowired
    AuthorService authorService;

    @Autowired
    BookRepository bookRepository;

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

}
